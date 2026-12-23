#!/usr/bin/env python3
"""Po `npx cap add android`: ikony z build/icon.png, zapis do Dokumentów na starszych Androidach, bez kopii w chmurze."""
import os, re, shutil
from PIL import Image
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
main = os.path.join(root, 'android', 'app', 'src', 'main')
src = Image.open(os.path.join(root, 'build', 'icon.png')).convert('RGBA')
for d, px in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    f = os.path.join(main, 'res', f'mipmap-{d}'); os.makedirs(f, exist_ok=True)
    for name in ('ic_launcher.png', 'ic_launcher_round.png'):
        src.resize((px, px), Image.LANCZOS).save(os.path.join(f, name))
shutil.rmtree(os.path.join(main, 'res', 'mipmap-anydpi-v26'), ignore_errors=True)
p = os.path.join(main, 'AndroidManifest.xml'); m = open(p, encoding='utf-8').read()
perm = ('<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="29" />\n'
        '    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />\n')
if 'WRITE_EXTERNAL_STORAGE' not in m: m = m.replace('</manifest>', '    ' + perm + '</manifest>')
m = re.sub(r'android:allowBackup="true"', 'android:allowBackup="false" android:requestLegacyExternalStorage="true"', m)
open(p, 'w', encoding='utf-8').write(m)
print('android-setup: gotowe')
