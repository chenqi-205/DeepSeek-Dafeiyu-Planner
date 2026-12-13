"""Compile weights only. No imagery is loaded by this script."""
import collections,io,pickle,zipfile,re,hashlib
from pathlib import Path
import numpy as np
import onnx
from onnx import helper as h, numpy_helper as nh,TensorProto as T
assert hashlib.sha256(Path('anime.pth').read_bytes()).hexdigest()=='b8a8376811077954d82ca3fcf476f1ac3da3e8a68a4f4d71363008000a18b75d'
assert hashlib.sha256(Path('x2.glsl').read_bytes()).hexdigest()=='4c53ec2e287908f7ee7bcb266b0170421626d663576468b7d7dafc62962649a4'
class WeightReader(pickle.Unpickler):
 def find_class(self,a,b):
  return {('collections','OrderedDict'):collections.OrderedDict,('torch','FloatStorage'):None,('torch._utils','_rebuild_tensor_v2'):lambda mem,offset,shape,stride,grad,hooks:np.frombuffer(mem,dtype='<f4',offset=offset*4).reshape(shape)}[(a,b)]
 def persistent_load(self,v):return z.read('archive/data/'+v[2])
with zipfile.ZipFile('anime.pth') as z:
 params=WeightReader(io.BytesIO(z.read('archive/data.pkl'))).load()['params']
def graph(name,N):
 global nodes,ini
 nodes=[];ini=[]
def data(k,v):
 ini.append(nh.from_array(np.asarray(v,dtype='float32'),name=k))
 return k
def op(kind,inputs,**attrs):
 key='y'+str(len(nodes));nodes.append(h.make_node(kind,inputs,[key],**attrs))
 return key
def conv(name,x,w,b):
 return op('Conv',[x,data(name+'k',w),data(name+'b',b)],pads=[1]*4)
def save(name,x,s,mode):
 x=op('DepthToSpace',[x],blocksize=s,mode='CRD')
 base=op('Resize',['input','',data('scales',[1,1,s,s])],mode=mode,coordinate_transformation_mode='half_pixel' if mode=='linear' else 'asymmetric',nearest_mode='floor')
 output=op('Add',[x,base])
 def value(k):return h.make_tensor_value_info(k,T.FLOAT,[1,3,None,None])
 model=h.make_model(h.make_graph(nodes,name,[value('input')],[value(output)],initializer=ini),opset_imports=[h.make_opsetid('',17)],ir_version=9)
 onnx.checker.check_model(model)
 onnx.save(model,name+'.onnx')
graph('esr',4);x='input'
for i in range(0,35,2):
 s='body.'+str(i);x=conv(s,x,params[s+'.weight'],params[s+'.bias'])
 if i!=34:x=op('PRelu',[x,data('a'+str(i),params['body.'+str(i+1)+'.weight'].reshape(-1,1,1))])
save('esr',x,4,'nearest')
graph('refine',2);x='input'
for i,section in enumerate(Path('x2.glsl').read_text().split('//!DESC')[1:5]):
 w=np.zeros((4,3 if i==0 else 8,3,3),dtype='float32')
 if i:
  x=op('Concat',[op('Relu',[x]),op('Relu',[op('Neg',[x])])],axis=1)
 mats=re.findall(r'mat4\(([^)]+)\) \* go_(\d)\(([-.0-9]+), ([-.0-9]+)\)',section)
 assert len(mats)==(9 if not i else 18)
 for coeffs,component,dx,dy in mats:
  coeffs=np.fromstring(coeffs,sep=',').reshape(4,4).T
  off=int(component)*4
  w[:,off:off+4,1+int(float(dy)),1+int(float(dx))]=coeffs[:,:min(4,w.shape[1])]
 bias=np.fromstring(re.search(r'result \+= vec4\(([^)]+)',section)[1],sep=',')
 x=conv(str(i),x,w,bias)
save('refine',x,2,'linear')
