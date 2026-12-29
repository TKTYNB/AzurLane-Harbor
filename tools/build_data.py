"""Build public tables with Harbor's validated updater. No game or account required."""
import argparse
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import profiles
import update_static


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('regions', nargs='+', type=str.upper, choices=profiles.REGIONS,
                        help='One or more regions in build order (default: JP)')
    args = parser.parse_args(sys.argv[1:] or ['JP'])
    for region in dict.fromkeys(args.regions):
        print(f'Building {region} public data...', flush=True)
        update_static.run(lambda message: print(f'[{region}] {message}', flush=True), region=region)
        print(f'[{region}] Published {len(update_static.OUTPUTS)} public tables.', flush=True)


if __name__ == '__main__':
    main()
