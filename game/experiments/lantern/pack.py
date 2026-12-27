"""Build and read back the two-file portable edition without modifying its HTML."""
from hashlib import sha256
from pathlib import Path
import json
import zipfile

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / 'output' / 'lantern'
RELEASE = ROOT / 'release'
ZIP = RELEASE / '奇点收割-末班渡-离线版.zip'
META = WORK / 'portable.json'
manifest = json.loads((WORK / 'release.json').read_text('utf-8'))
game = (RELEASE / 'index.html').read_bytes()
assert sha256(game).hexdigest() == manifest['files']['index.html']
readme = (RELEASE / 'README.md').read_text(encoding='utf-8')
instructions = '\r\n'.join(s.lstrip('# ').replace('**', '') for s in readme.splitlines()) + '\r\n'
files = {'index.html': game, '怎么玩.txt': instructions.encode('utf-8-sig')}
candidate = WORK / 'portable.zip'
with zipfile.ZipFile(candidate, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for name, blob in files.items():
        info = zipfile.ZipInfo(name, date_time=(2026, 12, 27, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.create_system = 0
        info.external_attr = 32
        z.writestr(info, blob, compresslevel=9)

digest = sha256(candidate.read_bytes()).hexdigest()
if ZIP.exists():
    known = json.loads(META.read_text('utf-8'))['zipSha256'] if META.exists() else None
    assert sha256(ZIP.read_bytes()).hexdigest() in (known, digest), 'Local zip changed since packaging'
ZIP.write_bytes(candidate.read_bytes())
assert sha256(ZIP.read_bytes()).hexdigest() == digest
stored = {}
unpack = WORK / 'unpacked' / digest[:12] / '末班渡 离线游戏'
unpack.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(ZIP) as z:
    assert z.testzip() is None
    assert z.namelist() == list(files)
    for name, blob in files.items():
        data = z.read(name)
        assert data == blob
        dest = unpack / name
        dest.write_bytes(data)
        assert dest.read_bytes() == blob
        stored[name] = sha256(data).hexdigest()
result = {'name': ZIP.name, 'bytes': ZIP.stat().st_size, 'zipSha256': digest, 'files': stored,
          'unpacked': str((unpack / 'index.html').relative_to(ROOT)).replace('\\', '/')}
META.write_text(json.dumps(result, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')
print(ZIP.name, result['bytes'], digest)
