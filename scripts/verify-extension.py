#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL-2.0 was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Validate that every local path referenced by the WebExtension manifest exists."""
from __future__ import annotations
import json,sys
from pathlib import Path
from typing import Any
ROOT=Path(__file__).resolve().parents[1]
EXT=ROOT/'extension'
def _icons(value:Any,out:set[str])->None:
    if isinstance(value,str): out.add(value)
    elif isinstance(value,dict): out.update(v for v in value.values() if isinstance(v,str))
def referenced(manifest:dict[str,Any])->set[str]:
    out:set[str]=set()
    bg=manifest.get('background',{})
    if isinstance(bg,dict):
        out.update(v for v in bg.get('scripts',[]) if isinstance(v,str))
        if isinstance(bg.get('service_worker'),str): out.add(bg['service_worker'])
    for entry in manifest.get('content_scripts',[]):
        if isinstance(entry,dict):
            for key in ('js','css'): out.update(v for v in entry.get(key,[]) if isinstance(v,str))
    for key in ('browser_action','page_action','sidebar_action'):
        section=manifest.get(key,{})
        if isinstance(section,dict):
            for item in ('default_popup','default_panel'):
                if isinstance(section.get(item),str): out.add(section[item])
            _icons(section.get('default_icon'),out)
    options=manifest.get('options_ui',{})
    if isinstance(options,dict) and isinstance(options.get('page'),str): out.add(options['page'])
    overrides=manifest.get('chrome_url_overrides',{})
    if isinstance(overrides,dict): out.update(v for v in overrides.values() if isinstance(v,str))
    _icons(manifest.get('icons'),out)
    for entry in manifest.get('web_accessible_resources',[]):
        if isinstance(entry,str): out.add(entry)
        elif isinstance(entry,dict): out.update(v for v in entry.get('resources',[]) if isinstance(v,str))
    return out
def main()->int:
    try: manifest=json.loads((EXT/'manifest.json').read_text(encoding='utf-8'))
    except (OSError,json.JSONDecodeError) as exc:
        print(f'Manifest okunamadı: {exc}',file=sys.stderr);return 1
    gecko_id=manifest.get('browser_specific_settings',{}).get('gecko',{}).get('id')
    if manifest.get('manifest_version')!=2 or not gecko_id:
        print('Manifest sürümü veya Gecko kimliği geçersiz.',file=sys.stderr);return 1
    missing=[]
    for rel in sorted(referenced(manifest)):
        path=(EXT/rel).resolve()
        try:path.relative_to(EXT.resolve())
        except ValueError:missing.append(f'{rel} (uzantı dizini dışına çıkıyor)');continue
        if not path.is_file():missing.append(rel)
    if missing:
        print('Manifest kaynakları eksik:',file=sys.stderr)
        for item in missing:print(f'  - {item}',file=sys.stderr)
        return 1
    print(f'Manifest doğrulandı: {len(referenced(manifest))} kaynak mevcut.')
    return 0
if __name__=='__main__':raise SystemExit(main())
