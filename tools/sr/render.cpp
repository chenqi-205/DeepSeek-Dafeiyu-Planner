// Batch animation texture renderer. All processing stays on the local machine.
#include "onnxruntime_cxx_api.h"
#include <algorithm>
#include <array>
#include <chrono>
#include <cstdio>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <vector>
#include <cmath>
using namespace std;
namespace fs=std::filesystem;
using byte_t=unsigned char;
using F=vector<float>;
extern "C" byte_t* WebPDecodeRGBA(const byte_t*,size_t,int*,int*);
extern "C" size_t WebPEncodeRGBA(const byte_t*,int,int,int,float,byte_t**);
extern "C" void WebPFree(void*);
Ort::Env env(ORT_LOGGING_LEVEL_ERROR,"Dafeiyu");
struct Net{
 Ort::Session session{nullptr}; Ort::AllocatorWithDefaultOptions allocator;
 Net(const string&name,int n){
  Ort::SessionOptions opts;opts.SetIntraOpNumThreads(n);opts.SetInterOpNumThreads(1);
  opts.AddConfigEntry("session.intra_op.allow_spinning","0");opts.DisableCpuMemArena();
  session=Ort::Session(env,name.c_str(),opts);
 }
 F render(F& pixels,int d){
  auto mi=Ort::MemoryInfo::CreateCpu(OrtArenaAllocator,OrtMemTypeDefault);
  int64_t dims[]={1,3,d,d};
  auto tensor=Ort::Value::CreateTensor<float>(mi,pixels.data(),pixels.size(),dims,4);
  auto k=session.GetOutputNameAllocated(0,allocator);
  const char* in[]={"input"};const char* out[]={k.get()};
  auto y=session.Run(Ort::RunOptions{nullptr},in,&tensor,1,out,1);
  auto* ptr=y[0].GetTensorData<float>();return F(ptr,ptr+y[0].GetTensorTypeAndShapeInfo().GetElementCount());
 }
};
float clampf(float x){return clamp(x,0.f,1.f);}
struct Axis {
 int p[4];float w[4];
 Axis(int i,int n,int m){
  float x=(i+.5f)*n/m-.5f;int c=floor(x);float z=x-c;
  for(int j=0;j<4;j++)p[j]=clamp(c-1+j,0,n-1);
  w[0]=-.5f*z*(1-z)*(1-z);w[1]=1+z*z*(1.5f*z-2.5f);w[2]=z*(.5f+z*(2-1.5f*z));w[3]=-.5f*z*z*(1-z);
 }
};
inline float cubic(const float* src,const Axis&x,const Axis& y,int n){
 float r=0;
 for(int i=0;i<4;i++){
  const auto* p=src+y.p[i]*n;
  r+=y.w[i]*(x.w[0]*p[x.p[0]]+x.w[1]*p[x.p[1]]+x.w[2]*p[x.p[2]]+x.w[3]*p[x.p[3]]);
 }
 return r;
}
void save(const string&path,int m,const F& rgb,int d,const F&alpha,int a,float quality){
 vector<Axis>cx,ax;for(int x=0;x<m;x++){cx.emplace_back(x,d,m);ax.emplace_back(x,a,m);}
 vector<byte_t> result(size_t(m)*m*4);
 for(int y=0;y<m;y++)for(int x=0;x<m;x++){
  int i=4*(x+y*m);
  const float v=clampf((cubic(alpha.data(),ax[x],ax[y],a)-.065f)*1.145f);
  if(v<.006f)continue;
  result[i+3]=int(v*255+.5f);
  for(int j=0;j<3;j++) result[i+j]=int(clampf(cubic(rgb.data()+j*d*d,cx[x],cx[y],d))*255+.5f);
 }
 byte_t* data;size_t size=WebPEncodeRGBA(result.data(),m,m,4*m,quality,&data);
 if(size<4096)throw runtime_error("encode error");
 fs::create_directories(fs::path(path).parent_path());
 ofstream f(path+".part",ios::binary);f.write((const char*)data,size);f.close();if(!f)throw runtime_error("file error");
 fs::rename(path+".part",path);WebPFree(data);
}
int main(int argc,char**argv){
 if (argc<6)return 1;
 Net esr("esr.onnx",atoi(argv[1])),small("refine.onnx",atoi(argv[1]));
 fs::path input(argv[2]);string name=input.stem(),dest=argv[3];
 ifstream in(input,ios::binary);vector<byte_t> buf((istreambuf_iterator<char>(in)),{});
 int w,h;auto sheet=WebPDecodeRGBA(buf.data(),buf.size(),&w,&h);if(!sheet||w!=1448||h!=1086)throw runtime_error("sheet");
 const int n=362,N=n*n;
 for(int frame=atoi(argv[4]);frame<atoi(argv[5]);frame++){
  string rel="/"+name+"/"+(frame<9?"0":"")+to_string(frame+1)+".webp";
  if(fs::exists(dest+"/uhd"+rel)&&fs::exists(dest+"/retina"+rel))continue;
  const auto t=chrono::steady_clock::now();
  F pixels(3*N),matte(3*N);vector<int> filled(N);
  for (int i=0;i<N;i++){
   auto q=sheet+4*((frame/4*n+i/n)*w+frame%4*n+i%n);
   float a=q[3]/255.f;
   if(name=="walk")a=clampf(1.86f*a-.86f);
   else a=clampf((a-.024f)*1.034f);
   for(int j=0;j<3;j++){pixels[i+j*N]=q[j]/255.f;matte[i+j*N]=a;}
   filled[i]=a>.37f;
  }
  // Extend edge color before neural reconstruction so transparent corners do not turn black.
  for(int r=0;r<6;r++){
   auto mask=filled;
   for(int y=1;y<n-1;y++)for(int x=1;x<n-1;x++){
    int i=y*n+x;if(mask[i])continue;
    int count=0;float sum[3]={};
    for(int k:{-1,1,-n,n})if(mask[i+k]){for(int z=0;z<3;z++)sum[z]+=pixels[i+k+z*N];count++;}
    if(count){for(int z=0;z<3;z++)pixels[i+z*N]=sum[z]/count;filled[i]=1;}
   }
  }
  F rgb=esr.render(pixels,n);
  for(auto&c:rgb)c=clampf(c);
  F mask2=small.render(matte,n),mask4=small.render(mask2,2*n);
  const auto t1=chrono::steady_clock::now();
  save(dest+"/retina"+rel,724,rgb,1448,mask4,1448,92);
  F enhanced=small.render(rgb,1448);
  const auto t2=chrono::steady_clock::now();
  save(dest+"/uhd"+rel,3840,enhanced,2896,mask4,1448,92);
  auto t3=chrono::steady_clock::now();
  cerr<<rel<<" neural="<<chrono::duration<double>(t1-t).count()<<" detail="<<chrono::duration<double>(t2-t1).count()<<" export="<<chrono::duration<double>(t3-t2).count()<<" bytes="<<fs::file_size(dest+"/uhd"+rel)<<endl;
 }
 WebPFree(sheet);return 0;
}
