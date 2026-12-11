from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import argparse, hashlib, json

root=Path(__file__).resolve().parent.parent
parser=argparse.ArgumentParser(description='Package a clean, ready-to-run JolGo MVP')
version=json.loads((root/'package.json').read_text())['version']
parser.add_argument('--output',type=Path,default=root.parent/f'JolGo_MVP_{version}.zip')
args=parser.parse_args()
if not (root/'dist/index.html').is_file(): raise SystemExit('Run npm run build first.')
excluded={'node_modules','data','.git','.DS_Store','__pycache__','.env','coverage','backups'}
files=[p for p in root.rglob('*') if p.is_file() and not any(part in excluded for part in p.relative_to(root).parts) and p.suffix not in ['.log','.zip','.pyc','.sqlite'] and not (p.name.startswith('.env') and p.name != '.env.example') and '.sqlite' not in p.name]
args.output.parent.mkdir(parents=True,exist_ok=True)
with ZipFile(args.output,'w',ZIP_DEFLATED,compresslevel=9) as z:
    for path in sorted(files): z.write(path,Path('jolgo-app')/path.relative_to(root))
with ZipFile(args.output) as z:
    assert z.testzip() is None
    assert all(not any(part in excluded for part in Path(name).parts) for name in z.namelist())
    assert len(z.namelist())==len(files)
    for path in files: assert z.read((Path('jolgo-app')/path.relative_to(root)).as_posix())==path.read_bytes()
print(json.dumps({'archive':str(args.output),'files':len(files),'size_mb':round(args.output.stat().st_size/1024/1024,2),'sha256':hashlib.sha256(args.output.read_bytes()).hexdigest(),'integrity':'passed'},ensure_ascii=False,indent=2))
