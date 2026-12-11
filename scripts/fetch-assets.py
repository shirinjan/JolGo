"""Fetch licensed reference images and a public-domain map. Build does not need this script."""
import json, urllib.request, urllib.parse, re, time, subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
def get(url):
    return subprocess.run(['curl','-fsSL','--connect-timeout','10','--max-time','35','-A','JolGoDemo/0.1 (educational travel prototype)',url],check=True,capture_output=True).stdout
def clean(s): return re.sub('<[^>]+>','',s or '').strip()
pages={'issyk-kul':'Issyk-Kul','song-kol':'Song_Köl','ala-archa':'Ala_Archa_National_Park','jeti-oguz':'Jeti-Ögüz_Rocks','burana':'Burana_Tower','karakol':'Karakol','tash-rabat':'Tash_Rabat'}
credits=[]
for key,title in pages.items():
    try:
        summary=json.loads(get('https://en.wikipedia.org/api/rest_v1/page/summary/'+urllib.parse.quote(title)))
        original=summary.get('originalimage',summary.get('thumbnail',{})).get('source')
        if not original: raise RuntimeError('no image')
        parts=urllib.parse.urlparse(original).path.split('/')
        filename=urllib.parse.unquote(parts[-2] if '/thumb/' in original else parts[-1])
        args=urllib.parse.urlencode({'action':'query','format':'json','prop':'imageinfo','iiprop':'url|extmetadata','iiurlwidth':1600,'titles':'File:'+filename})
        meta=json.loads(get('https://commons.wikimedia.org/w/api.php?'+args))
        info=next(iter(meta['query']['pages'].values()))['imageinfo'][0]
        ext=info['extmetadata']
        license=clean(ext.get('LicenseShortName',{}).get('value'))
        if not any(x in license.lower() for x in ('cc','public domain','pd','gfdl')): raise RuntimeError('unsupported license '+license)
        url=info.get('thumburl',info['url'])
        target=ROOT/'public/images'/f'{key}.jpg'
        target.write_bytes(get(url))
        credits.append({'file':f'/images/{key}.jpg','title':filename,'author':clean(ext.get('Artist',{}).get('value')),'license':license,'licenseUrl':ext.get('LicenseUrl',{}).get('value',''),'source':info['descriptionurl'],'changes':'Resized by Wikimedia; cropped to fit in the interface.'})
        print(key,license,target.stat().st_size,flush=True)
    except Exception as e: print('FAILED',key,str(e),flush=True)
    time.sleep(.5)
(ROOT/'public/image-credits.json').write_text(json.dumps(credits,ensure_ascii=False,indent=2))
url='https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson'
world=json.loads(get(url))
features=[f for f in world['features'] if f['properties'].get('ADM0_A3') in ['KGZ','KAZ','TJK','UZB','CHN']]
for f in features: f['properties']={'name':f['properties']['NAME'],'code':f['properties']['ADM0_A3']}
(ROOT/'public/region.geojson').write_text(json.dumps({'type':'FeatureCollection','features':features},separators=(',',':')))
print('Map features',len(features))
