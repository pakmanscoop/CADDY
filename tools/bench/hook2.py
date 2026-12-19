import sys
src,dst=sys.argv[1],sys.argv[2]
s=open(src).read().rstrip()
assert s.endswith('}')
hook="""
window.__c={THREE,comps,nodes,P,cam,renderer,scene,rebuild,hitAt,select,selOfComp,selOfNode,applySection,setSection,SECS,scan,afterShow,setShow,renderNow,snapshot,rebuildOutlines,renderSecCtl,renderPanelProps,renderPop,cut,fbTarget,get diag(){return diag},MC,V3,measure,edgesOf,treeOf,rayHit,planeCut,areaOf,treeFor,get secOn(){return secOn},view,cv};
"""
open(dst,'w').write(s[:-1]+hook+'}\n')
