"""Make a self-contained model page (viewer inlined) from a CADDY model page.
Use only as a fallback when a page cannot load hash-caddy from jsdelivr.
  python3 tools/inline.py examples/incense-holder.html out.html"""
import re,sys,pathlib
root=pathlib.Path(__file__).resolve().parent.parent
js=(root/'viewer/caddy.js').read_text()
js=re.sub(r'^export \{THREE\};\n','',js,flags=re.M);js=re.sub(r'^export ','',js,flags=re.M)
page=pathlib.Path(sys.argv[1]).read_text()
page=re.sub(r',"caddy":"[^"]+"','',page)
page=re.sub(r"import \{[^}]*\} from 'caddy';",lambda m:js,page,count=1)
pathlib.Path(sys.argv[2]).write_text(page)
