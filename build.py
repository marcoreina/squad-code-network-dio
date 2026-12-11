"""Build the dependency-free, standalone SQUAD/CODE interface.

    python build.py          regenerates src/avatars.js (when Pillow is available) and writes index.html
    python build.py --copy   also writes ../squad-code-network.html (a copy next to the repo folder)
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def build(copy: bool = False) -> None:
    # Re-embed the avatar gallery from assets/*.png when Pillow is available; otherwise keep src/avatars.js.
    try:
        import importlib.util
        spec = importlib.util.spec_from_file_location('build_avatars', ROOT / 'scripts/build-avatars.py')
        module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
        module.build_avatars()
    except ImportError:
        print('Pillow not installed: keeping the existing src/avatars.js')
    args = ['node', str(ROOT / 'scripts/build.mjs')]
    if copy:
        args.append('--copy')
    subprocess.run(args, cwd=ROOT, check=True)


if __name__ == '__main__':
    build(copy='--copy' in sys.argv[1:])
