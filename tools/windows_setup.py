"""Build the per-user x64 MSI from the Git index. Requires Windows, Git and Python 3.11+."""
import hashlib
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import tempfile
import urllib.request
import uuid
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist"
CACHE = ROOT / "build" / "downloads"
PYTHON = ("https://www.python.org/ftp/python/3.14.11/python-3.14.11-embed-amd64.zip",
          "52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964")
WIX = ("https://github.com/wixtoolset/wix3/releases/download/wix3141rtm/wix314-binaries.zip",
       "6ac824e1642d6f7277d0ed7ea09411a508f6116ba6fae0aa5f2c7daa2ff43d31")
NAMESPACE = uuid.UUID("34c9e806-fc8b-420a-ac52-1649beba0403")
WIX_XML = "http://schemas.microsoft.com/wix/2006/wi"


def unpack(package, dest):
    url, expected = package
    cache = CACHE / url.rsplit("/", 1)[-1]
    if not cache.exists():
        cache.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(url, timeout=120) as response:
            cache.write_bytes(response.read())
    if hashlib.sha256(cache.read_bytes()).hexdigest() != expected:
        raise ValueError(f"Unexpected SHA256, check the upstream release and {cache.name}")
    with zipfile.ZipFile(cache) as archive:
        archive.extractall(dest)


def shipped(path):
    """Allow application files only. No profiles, build output or downloaded game data."""
    if path.name.endswith(("_test.py", "_test.js")) or path.name.startswith("test_"):
        return False
    parent = str(path.parent)
    if parent == ".":
        return path.suffix in {".py", ".pyw", ".md"} or path.name in {"LICENSE", "example-fleet.json"}
    if parent == "static":
        return path.suffix in {".css", ".js", ".svg", ".html", ".png"} or path.name == "lucide-license.txt"
    if parent == "data":
        return path.suffix in {".py", ".md"} or path.name == "economy.json"
    return parent in {"docs", "docs/runtime-licenses"} and path.suffix in {".md", ".txt", ".rst"}


def collect(dest):
    # Build the index only so account files and downloaded data never enter the MSI.
    archive = dest.parent / "tracked.zip"
    tree = subprocess.check_output(["git", "write-tree"], cwd=ROOT, text=True).strip()
    subprocess.run(["git", "archive", "--format=zip", "-o", str(archive), tree], cwd=ROOT, check=True)
    with zipfile.ZipFile(archive) as z:
        for name in z.namelist():
            if shipped(PurePosixPath(name)):
                z.extract(name, dest)
    for name in ("Harbor.pyw", "static/index.html", "data/economy.json", "LICENSE",
                 "static/lucide-license.txt", "THIRD_PARTY.md"):
        if not (dest / name).is_file():
            raise ValueError(f"Missing required file in Git index: {name}")
    return re.search(r"^VERSION=['\"]([\d.]+)", (dest / "server.py").read_text("utf8"), re.M)[1]


def manifest(dest, output):
    """Stable component IDs and HKCU key paths allow per-user upgrades."""
    root = ET.Element("Wix", xmlns=WIX_XML)
    fragment = ET.SubElement(root, "Fragment")
    group = ET.SubElement(fragment, "ComponentGroup", Id="Files")
    folders = {dest: ET.SubElement(fragment, "DirectoryRef", Id="INSTALLDIR")}
    for path in sorted(dest.rglob("*")):
        relative = path.relative_to(dest).as_posix()
        key = uuid.uuid5(NAMESPACE, relative.lower())
        parent = folders[path.parent]
        if path.is_dir():
            folders[path] = ET.SubElement(parent, "Directory", Id="D"+key.hex, Name=path.name)
            continue
        component = ET.SubElement(parent, "Component", Id="C"+key.hex, Guid=str(key), Win64="yes")
        ET.SubElement(group, "ComponentRef", Id="C"+key.hex)
        ET.SubElement(component, "File", Id="F"+key.hex, Name=path.name, Source=str(path))
        ET.SubElement(component, "RegistryValue", Root="HKCU", Type="integer", Value="1",
                      Key=r"Software\TKTYNB\AzurLane-Harbor\Files", Name=key.hex, KeyPath="yes")
    # Remove empty managed directories only. User-created files must survive uninstall.
    cleanup = next(fragment.iter("Component"))
    for path, folder in folders.items():
        if path != dest:
            ET.SubElement(cleanup, "RemoveFolder", Id="R"+folder.get("Id"), Directory=folder.get("Id"), On="uninstall")
    ET.indent(root)
    ET.ElementTree(root).write(output, encoding="utf-8", xml_declaration=True)


def build(tmp):
    app, wix = tmp / "app", tmp / "wix"
    version = collect(app)
    unpack(PYTHON, app / "runtime")
    sys.path.insert(0, str(app))
    sys.dont_write_bytecode = True
    from trials import compile_engine
    source = subprocess.check_output(["git", "show", ":BattleTrials.cs"], cwd=ROOT)
    (tmp / "BattleTrials.cs").write_bytes(source)
    compile_engine(tmp / "BattleTrials.cs", app / "runtime" / "BattleTrials.exe")
    with (app / "runtime/python314._pth").open("ab") as config:
        config.write(b"..\r\n")
    unpack(WIX, wix)
    if any(path.name == '__pycache__' or path.suffix in ('.pyc', '.pyo') for path in app.rglob('*')):
        raise ValueError('Unexpected Python bytecode in the installation image')
    manifest(app, tmp / "files.wxs")
    target = OUT / f"AzurLane-Harbor-{version}-win-x64-Setup.msi"
    subprocess.run([wix / "candle.exe", "-nologo", "-arch", "x64", f"-dVersion={version}",
                    ROOT / "tools/setup.wxs", "files.wxs"], cwd=tmp, check=True)
    # ICE91 applies to per-machine installs. Harbor only supports per-user installation.
    subprocess.run([wix / "light.exe", "-nologo", "-spdb", "-sice:ICE91", "-out", target, "setup.wixobj",
                    "files.wixobj"], cwd=tmp, check=True)
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    target.with_suffix(".msi.sha256").write_bytes(f"{digest}  {target.name}\n".encode("ascii"))
    print(target.name, digest)


if __name__ == "__main__":
    if sys.platform != "win32":
        sys.exit("Build the MSI on Windows x64.")
    OUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=OUT) as temp:
        build(Path(temp))
