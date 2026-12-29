// Local event-based trials. Build with .NET Framework csc.exe and System.Web.Extensions.
// Input probabilities and damage are precomputed by Harbor, see data/TRIALS.md.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;

public static class BattleTrials
{
    public sealed class Request
    {
        public int seed, trials;
        public double loss = .15, torpedoLow = .35, torpedoHigh = .50, effective = 1;
        public double[] frontWeights = {50, 20, 30};
        public Fight[] fights;
    }

    public sealed class Fight
    {
        public int team;
        public double duration, hp, exposeStart, exposeEnd, raidMax;
        public bool boss;
        public Ship[] ships;
        public Batch[] outgoing, incoming, heals;
        internal readonly List<Batch> events = new List<Batch>();
    }

    public sealed class Ship
    {
        public double hp, healThreshold = .2, healRatio = .15, invincible = 8;
        public bool carrier;
        public string emergency;
        public int? firstAidSource;
    }

    public class Hit
    {
        public double damage, hit = 1, crit, critScale = 1.5;

        // The input already includes both expectations. Undo them once, then
        // draw one hit and crit for the batch instead of applying them twice.
        internal double Roll(Random rng)
        {
            if (damage <= 0 || hit <= 0 || (hit < 1 && rng.NextDouble() >= hit)) return 0;
            double scale = crit > 0 && rng.NextDouble() < crit ? critScale : 1;
            return damage * scale / (hit * (1 + crit * (critScale - 1)));
        }
    }

    public sealed class Batch : Hit
    {
        public double t, ratio;
        public int ship = -1, target = -1;
        public string kind, scope;
        public bool back, sourceHp;
        public Hit[] targets;
        internal int order, action;
    }

    static void Check(bool ok, string reason)
    {
        if (!ok) throw new InvalidDataException(reason);
    }

    static bool Range(double n, double max)
    {
        return n >= 0 && n <= max;
    }

    static void ValidateHit(Hit h)
    {
        Check(Range(h.damage, 1e12) && Range(h.hit, 1) && Range(h.crit, 1)
            && h.critScale >= 1 && h.critScale <= 10 && (h.hit == 0 || h.hit >= 1e-9), "Invalid hit");
    }

    static void Append(Fight f, Batch[] batches, int action)
    {
        if (batches == null) return;
        foreach (Batch b in batches)
        {
            Check(b != null && Range(b.t, 600), "Invalid batch time");
            if (action == 2)
            {
                Check(b.targets != null && b.targets.Length == 6, "Expected six target slots");
                foreach (Hit h in b.targets) if (h != null) ValidateHit(h);
            }
            else
            {
                Check(b.ship >= 0 && b.ship < 6 && f.ships[b.ship] != null, "Invalid source ship");
                if (action == 1) ValidateHit(b);
                else
                {
                    Check(Range(b.ratio, 1), "Invalid heal ratio");
                    switch (b.scope)
                    {
                        case "target": Check(b.target >= 0 && b.target < 6, "Invalid heal target"); break;
                        case "front": case "back": case "all": case "self": case "random":
                        case "lowest": case "lowestBack": break;
                        default: throw new InvalidDataException("Invalid heal scope");
                    }
                }
            }
            b.action = action;
            b.order = f.events.Count;
            if (b.t <= f.duration) f.events.Add(b);
        }
    }

    static void Prepare(Request r)
    {
        Check(r != null && r.trials > 0 && r.trials <= 10000 && r.fights != null
            && r.fights.Length > 0 && r.fights.Length <= 32, "Invalid trial or fight count");
        Check(Range(r.loss, 1) && Range(r.effective, 1) && Range(r.torpedoLow, r.torpedoHigh)
            && Range(r.torpedoHigh, 1), "Invalid efficiency");
        Check(r.frontWeights != null && r.frontWeights.Length == 3, "Expected three front weights");
        double sum = 0;
        foreach (double weight in r.frontWeights)
        {
            Check(Range(weight, 1e6), "Invalid front weight");
            sum += weight;
        }
        Check(sum > 0, "Empty front weights");
        long work = 0;
        var fleets = new Dictionary<int, Ship[]>();
        foreach (Fight f in r.fights)
        {
            Check(f != null && f.team >= 0 && f.team < 32 && Range(f.hp, 1e12) && f.hp > 0
                && f.duration > 0 && f.duration <= 600 && Range(f.raidMax, .10)
                && Range(f.exposeStart, 600) && Range(f.exposeEnd, 600), "Invalid fight");
            Check(f.ships != null && f.ships.Length == 6 && f.ships[0] != null
                && (f.ships[3] != null || f.ships[4] != null || f.ships[5] != null), "Expected flagship and front line");
            Ship[] prior;
            fleets.TryGetValue(f.team, out prior);
            for (int i = 0; i < 6; i++)
            {
                Ship s = f.ships[i];
                if (prior != null)
                    Check((s == null) == (prior[i] == null) && (s == null || s.hp == prior[i].hp), "Fleet changed between fights");
                if (s == null) continue;
                Check(s.hp >= 1 && s.hp <= 1e9 && Range(s.healThreshold, 1)
                    && Range(s.healRatio, 1) && Range(s.invincible, 600), "Invalid ship");
                if (s.firstAidSource.HasValue) Check(s.firstAidSource >= 0 && s.firstAidSource < 6, "Invalid first aid source");
            }
            fleets[f.team] = f.ships;
            // Stable order for simultaneous events: healing, outgoing fire, incoming fire.
            Append(f, f.heals, 0);
            Append(f, f.outgoing, 1);
            Append(f, f.incoming, 2);
            work += (long)r.trials * f.events.Count;
            Check(work <= 120000000, "Too many event batches");
            f.events.Sort((a, b) => a.t == b.t ? a.order.CompareTo(b.order) : a.t.CompareTo(b.t));
        }
    }

    sealed class Battle
    {
        readonly Request settings;
        readonly Random random;
        readonly double[] expiry = new double[6];
        readonly bool[] aided = new bool[6];
        readonly double[] weights = new double[6];
        readonly int[] previousHeal = new int[6];
        readonly double[] previousTime = new double[6];
        readonly double[][] fleets = new double[32][];
        Fight f;
        double[] hp;
        double taken, dealt;

        internal Battle(Request r)
        {
            settings = r;
            random = new Random(r.seed);
        }

        internal void Reset()
        {
            Array.Clear(fleets, 0, fleets.Length);
        }

        int Choose(int start, int end)
        {
            double sum = 0;
            int alive = 0;
            for (int i = start; i < end; i++)
                if (hp[i] > 0) { sum += weights[i]; alive++; }
            if (alive == 0) return -1;
            double draw = random.NextDouble() * (sum > 0 ? sum : alive);
            for (int i = start; i < end; i++)
                if (hp[i] > 0 && (draw -= sum > 0 ? weights[i] : 1) < 0) return i;
            return -1;
        }

        int Target(Batch b)
        {
            if (!b.back)
            {
                Array.Copy(settings.frontWeights, 0, weights, 3, 3);
                return Choose(3, 6);
            }
            bool exposed = b.t >= f.exposeStart && b.t < f.exposeEnd;
            for (int i = 0; i < 3; i++)
                weights[i] = exposed && (i == 0 || f.ships[i] != null && f.ships[i].carrier) ? 2 : 1;
            return Choose(0, 3);
        }

        int RandomShip()
        {
            for (int i = 0; i < 6; i++) weights[i] = 1;
            return Choose(0, 6);
        }

        void Restore(int i, double amount)
        {
            if (hp[i] > 0 && expiry[i] == 0) hp[i] = Math.Min(f.ships[i].hp, hp[i] + amount);
        }

        void Heal(Batch b)
        {
            int start = b.scope == "front" ? 3 : 0;
            int end = b.scope == "back" || b.scope == "lowestBack" ? 3 : 6;
            int pick = -1;
            if (b.scope == "self") pick = b.ship;
            if (b.scope == "target") pick = b.target;
            if (b.scope == "random")
            {
                // Two same-time rolls from Volga prefer distinct recipients.
                for (int i = 0; i < 6; i++) weights[i] = 1;
                if (previousTime[b.ship] == b.t) weights[previousHeal[b.ship]] = 0;
                pick = Choose(0, 6);
                previousTime[b.ship] = b.t;
                previousHeal[b.ship] = pick;
            }
            if (b.scope == "lowest" || b.scope == "lowestBack")
                for (int i = start; i < end; i++)
                    if (hp[i] > 0 && expiry[i] == 0 && (pick < 0 || hp[i] / f.ships[i].hp < hp[pick] / f.ships[pick].hp)) pick = i;
            for (int i = start; i < end; i++)
                if (hp[i] > 0 && (pick < 0 || i == pick))
                    Restore(i, b.ratio * f.ships[b.sourceHp ? b.ship : i].hp);
        }

        void Hurt(int i, double damage, double time)
        {
            if (damage <= 0 || expiry[i] > 0) return;
            Ship s = f.ships[i];
            if (damage >= hp[i] && s.emergency == "damageControl" && s.invincible > 0)
            {
                damage = Math.Max(0, hp[i] - 1);
                expiry[i] = time + s.invincible;
            }
            taken += Math.Min(hp[i], damage);
            hp[i] = Math.Max(0, hp[i] - damage);
            if (hp[i] == 0 && s.emergency == "pearl")
                for (int j = 0; j < 6; j++) if (hp[j] > 0) Restore(j, .1 * f.ships[j].hp);
            int medic = s.firstAidSource ?? i;
            bool aid = s.firstAidSource.HasValue || s.emergency == "firstAid";
            if (aid && hp[medic] > 0 && !aided[medic] && expiry[i] == 0
                && hp[i] > 0 && hp[i] < s.healThreshold * s.hp)
            {
                Restore(i, s.healRatio * s.hp);
                aided[medic] = true;
            }
        }

        int Defeat()
        {
            if (hp[0] <= 0) return 1;
            return hp[3] + hp[4] + hp[5] <= 0 ? 2 : 0;
        }

        int Expire(double until, ref double time)
        {
            while (true)
            {
                int next = -1;
                for (int i = 0; i < 6; i++)
                    if (expiry[i] > 0 && expiry[i] <= until && (next < 0 || expiry[i] < expiry[next])) next = i;
                if (next < 0) return 0;
                time = expiry[next];
                expiry[next] = 0;
                taken += hp[next];
                hp[next] = 0;
                int failure = Defeat();
                if (failure != 0) return failure;
            }
        }

        internal bool Run(Fight fight, Summary row)
        {
            f = fight;
            hp = fleets[f.team];
            if (hp == null)
            {
                hp = fleets[f.team] = new double[6];
                for (int i = 0; i < 6; i++) if (f.ships[i] != null) hp[i] = f.ships[i].hp;
            }
            Array.Clear(expiry, 0, 6);
            Array.Clear(aided, 0, 6);
            for (int i = 0; i < 6; i++) previousTime[i] = -1;
            taken = dealt = 0;
            double time = 0;
            if (f.raidMax > 0)
            {
                int i = RandomShip();
                double loss = Math.Min(Math.Max(0, hp[i] - 1), random.NextDouble() * f.raidMax * f.ships[i].hp);
                hp[i] -= loss;
                taken += loss;
            }
            int failure = 0;
            bool hasTimers = false;
            foreach (Batch b in f.events)
            {
                if (hasTimers && (failure = Expire(b.t, ref time)) != 0) break;
                time = b.t;
                if (b.action == 2)
                {
                    int i = Target(b);
                    if (i < 0 || b.targets[i] == null) continue;
                    Hurt(i, b.targets[i].Roll(random), b.t);
                    if (expiry[i] > 0) hasTimers = true;
                    failure = Defeat();
                    if (failure != 0) break;
                }
                else if (hp[b.ship] > 0)
                {
                    if (b.action == 0) Heal(b);
                    else
                    {
                        double efficiency = b.kind == "torpedo" ? settings.torpedoLow +
                            random.NextDouble() * (settings.torpedoHigh - settings.torpedoLow) : settings.effective;
                        dealt += b.Roll(random) * efficiency * (f.boss ? 1 : 1 - settings.loss);
                        if (dealt >= f.hp) break;
                    }
                }
            }
            if (failure == 0 && dealt < f.hp)
            {
                failure = Expire(f.duration, ref time);
                if (failure == 0)
                {
                    time = f.duration;
                    failure = 3;
                }
            }
            row.Add(f, hp, failure, time, Math.Min(dealt, f.hp), taken);
            return failure == 0;
        }
    }

    sealed class Summary
    {
        readonly List<double> times = new List<double>(), flags = new List<double>(), leads = new List<double>();
        int cleared, flagshipLost, frontLost, timeouts;
        double elapsed, damage, taken, survivors;

        internal void Add(Fight f, double[] hp, int failure, double seconds, double output, double received)
        {
            if (failure == 0) cleared++;
            else if (failure == 1) flagshipLost++;
            else if (failure == 2) frontLost++;
            else timeouts++;
            times.Add(seconds);
            elapsed += seconds;
            damage += output;
            taken += received;
            flags.Add(hp[0] / f.ships[0].hp);
            if (f.ships[3] != null) leads.Add(hp[3] / f.ships[3].hp);
            for (int i = 0; i < 6; i++) if (hp[i] > 0) survivors++;
        }

        static double? Percentile(List<double> values, double p)
        {
            if (values.Count == 0) return null;
            values.Sort();
            return values[(int)Math.Ceiling(values.Count * p) - 1];
        }

        internal object Result()
        {
            int n = times.Count;
            return new {reached=n, cleared, flagshipLost, frontLost, timeouts,
                meanTime=n == 0 ? (double?)null : elapsed/n, elapsedP90=Percentile(times, .9),
                flagshipP10=Percentile(flags, .1), leadP10=Percentile(leads, .1),
                meanDamage=n == 0 ? (double?)null : damage/n, meanTaken=n == 0 ? (double?)null : taken/n,
                survivorsMean=n == 0 ? (double?)null : survivors/n};
        }
    }

    public static int Main()
    {
        var json = new JavaScriptSerializer {MaxJsonLength=12 * 1024 * 1024, RecursionLimit=24};
        try
        {
            Console.InputEncoding = new UTF8Encoding(false);
            Console.OutputEncoding = new UTF8Encoding(false);
            Request input = json.Deserialize<Request>(Console.In.ReadToEnd());
            Prepare(input);
            var rows = Array.ConvertAll(input.fights, f => new Summary());
            var sim = new Battle(input);
            int clears = 0;
            var clock = Stopwatch.StartNew();
            for (int n = 0; n < input.trials; n++)
            {
                sim.Reset();
                int i = 0;
                while (i < rows.Length && sim.Run(input.fights[i], rows[i])) i++;
                if (i == rows.Length) clears++;
            }
            clock.Stop();
            Console.WriteLine(json.Serialize(new {input.seed, input.trials, clears,
                elapsedMs=clock.Elapsed.TotalMilliseconds, rows=Array.ConvertAll(rows, row => row.Result())}));
            return 0;
        }
        catch (Exception ex)
        {
            Console.WriteLine(json.Serialize(new {error=ex is InvalidDataException ? ex.Message : "Invalid trial input"}));
            return 1;
        }
    }
}
