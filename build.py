"""Build the dependency-free, standalone SQUAD/CODE interface.

    python build.py          regenerates src/avatars.js (when Pillow is available) and writes index.html
    python build.py --copy   also writes ../squad-code-network.html (a copy next to the repo folder)
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def build(copy: bool = False) -> None:
    # Re-embed the avatar gallery from assets/*.png and assets/*.jpg when Pillow is available; otherwise keep src/avatars.js.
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
    try:
        subprocess.run(args, cwd=ROOT, check=True)
    except FileNotFoundError:
        print('Node.js not found on PATH. Install Node.js >= 22 and run "npm install" before building.', file=sys.stderr)
        sys.exit(1)
    except subprocess.CalledProcessError as exc:
        print('Build failed. Ensure Node.js dependencies are installed ("npm install").', file=sys.stderr)
        sys.exit(exc.returncode or 1)


if __name__ == '__main__':
    build(copy='--copy' in sys.argv[1:])
