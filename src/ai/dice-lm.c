/* A tiny language-model runner: Llama-style network, 8-bit weights, WebAssembly SIMD.
   It has no imports at all: it can only read and write its own memory. */
#include <wasm_simd128.h>
#define G 64
typedef signed char i8; typedef unsigned int u32;
extern unsigned char __heap_base;
static unsigned char *top;
static int D,H,KV,HD,FF,L,NV,NO,CTX;
static i8 *emb,*wq,*wk,*wv,*wo,*wg,*wu,*wd; static float *semb,*sq,*sk,*sv,*so,*sg,*su,*sd,*nrm;
static float *kc,*vc,*x,*xb,*q,*k,*v,*hg,*hu,*att,*logits,*cosT,*sinT; static i8 *qx; static float *qs;
static u32 *outs;
static float expf_(float x){ if(x<-87)return 0; if(x>88)x=88; float t=x*1.44269504f; int n=(int)(t<0?t-.5f:t+.5f); float r=x-n*0.693359375f+n*2.12194440e-4f;
  float p=1+r*(1+r*(.5f+r*(1.f/6+r*(1.f/24+r*(1.f/120+r*(1.f/720)))))); union{int i;float f;}u; u.i=(n+127)<<23; return p*u.f; }
static float sinx(double a,int c){ const double PI=3.14159265358979323846; if(c)a+=PI/2; double k=__builtin_floor(a/(2*PI)+.5); a-=k*2*PI; if(a>PI/2)a=PI-a; else if(a<-PI/2)a=-PI-a;
  double s=a*a; return a*(1-s/6*(1-s/20*(1-s/42*(1-s/72*(1-s/110*(1-s/156)))))); }
static void *al(u32 n){ top=(unsigned char*)(((u32)top+63)&~63u); void*p=top; top+=n; u32 need=((u32)top+65535)>>16,have=__builtin_wasm_memory_size(0); if(need>have&&__builtin_wasm_memory_grow(0,need-have)==(unsigned long)-1)return 0; return p; }
/* where the page should copy the model file (n bytes); 0 = not enough memory */
__attribute__((export_name("reserve"))) unsigned char* reserve(u32 n){ top=&__heap_base; return al(n); }
/* 1 = ready. Every size in the header is checked against the file length before use. */
__attribute__((export_name("init"))) int init(u32 *f,u32 n){
  if(n<64||f[0]!=0x314d4c44)return -1; D=f[1];H=f[2];KV=f[3];FF=f[4];L=f[5];NV=f[6];NO=f[7];CTX=f[8];
  if(D!=576||H!=9||KV!=3||FF!=1536||L<1||L>30||NV<256||NV>49152||NO<2||NO>NV||CTX<64||CTX>1024)return -2; HD=D/H;
  u32 kd=KV*HD; double need=64+4.0*NO+4.0*D*(2*L+1)+(double)NV*D/G*(G+4)+(double)L*(2.0*D*D+2.0*D*kd+3.0*D*FF)/G*(G+4);
  if((double)n!=need)return -3;
  u32*p=f+16; outs=p; p+=NO; for(int i=0;i<NO;i++)if(outs[i]>=(u32)NV)return -4; nrm=(float*)p; p+=D*(2*L+1);
  #define S(z,c) z=(float*)p; p+=(c)/G;
  S(semb,NV*D) S(sq,L*D*D) S(sk,L*D*kd) S(sv,L*D*kd) S(so,L*D*D) S(sg,L*D*FF) S(su,L*D*FF) S(sd,L*D*FF)
  i8*b=(i8*)p;
  #define W(z,c) z=b; b+=c;
  W(emb,NV*D) W(wq,L*D*D) W(wk,L*D*kd) W(wv,L*D*kd) W(wo,L*D*D) W(wg,L*D*FF) W(wu,L*D*FF) W(wd,L*D*FF)
  #define A(z,c) if(!(z=al((c)*4)))return -5;
  A(kc,L*CTX*kd) A(vc,L*CTX*kd) A(x,D) A(xb,D) A(q,D) A(k,kd) A(v,kd) A(hg,FF) A(hu,FF) A(att,CTX) A(logits,NO) A(cosT,CTX*HD/2) A(sinT,CTX*HD/2) A(qs,FF/G) if(!(qx=al(FF)))return -5;
  double r=1,step=1/1.4330125702369627; /* 100000^(1/32) */
  for(int i=0;i<HD/2;i++){ for(int t=0;t<CTX;t++){ cosT[t*HD/2+i]=sinx(t*r,1); sinT[t*HD/2+i]=sinx(t*r,0);} r*=step; }
  return 1; }
static void quant(const float*a,int n){ for(int g=0;g<n/G;g++,a+=G){ v128_t m=wasm_f32x4_splat(0); for(int i=0;i<G;i+=4)m=wasm_f32x4_pmax(m,wasm_f32x4_abs(wasm_v128_load(a+i)));
    float t[4],mx=0; wasm_v128_store(t,m); for(int i=0;i<4;i++)if(t[i]>mx)mx=t[i]; float s=mx/127; qs[g]=s; v128_t iv=wasm_f32x4_splat(s>0?1/s:0);
    #define C(o) wasm_i32x4_trunc_sat_f32x4(wasm_f32x4_nearest(wasm_f32x4_mul(wasm_v128_load(a+i+o),iv)))
    for(int i=0;i<G;i+=16)wasm_v128_store(qx+g*G+i,wasm_i8x16_narrow_i16x8(wasm_i16x8_narrow_i32x4(C(0),C(4)),wasm_i16x8_narrow_i32x4(C(8),C(12)))); } }
static inline float hs(v128_t a){ return wasm_f32x4_extract_lane(a,0)+wasm_f32x4_extract_lane(a,1)+wasm_f32x4_extract_lane(a,2)+wasm_f32x4_extract_lane(a,3); }
static inline float dot(const i8*w,const float*s,int n){ int ng=n/G; float r=0; const i8*b=qx; for(int g=0;g<ng;g++){ v128_t c=wasm_i32x4_splat(0);
    for(int i=0;i<G;i+=16,w+=16,b+=16){ v128_t A1=wasm_v128_load(w),B1=wasm_v128_load(b); /* |w|,|x|<=127 so two products fit in 16 bits */
      c=wasm_i32x4_add(c,wasm_i32x4_extadd_pairwise_i16x8(wasm_i16x8_add(wasm_i16x8_extmul_low_i8x16(A1,B1),wasm_i16x8_extmul_high_i8x16(A1,B1)))); }
    c=wasm_i32x4_add(c,wasm_i32x4_shuffle(c,c,2,3,0,1)); c=wasm_i32x4_add(c,wasm_i32x4_shuffle(c,c,1,0,3,2)); r+=(float)wasm_i32x4_extract_lane(c,0)*s[g]*qs[g]; } return r; }
static void mul(float*o,const i8*w,const float*s,int in,int out){ for(int i=0;i<out;i++)o[i]=dot(w+i*in,s+i*(in/G),in); }
static void rms(float*o,const float*a,const float*w){ v128_t s=wasm_f32x4_splat(0); for(int i=0;i<D;i+=4){v128_t t=wasm_v128_load(a+i); s=wasm_f32x4_add(s,wasm_f32x4_mul(t,t));}
  v128_t r=wasm_f32x4_splat(1/__builtin_sqrtf(hs(s)/D+1e-5f)); for(int i=0;i<D;i+=4)wasm_v128_store(o+i,wasm_f32x4_mul(wasm_f32x4_mul(wasm_v128_load(a+i),r),wasm_v128_load(w+i))); }
static void add(float*a,const float*b){ for(int i=0;i<D;i+=4)wasm_v128_store(a+i,wasm_f32x4_add(wasm_v128_load(a+i),wasm_v128_load(b+i))); }
static void rot(float*a,int pos){ const float*c=cosT+pos*HD/2,*s=sinT+pos*HD/2; for(int i=0;i<HD/2;i++){ float m=a[2*i],n=a[2*i+1]; a[2*i]=m*c[i]-n*s[i]; a[2*i+1]=m*s[i]+n*c[i]; } }
/* feed one token at position pos; returns logits (for the allowed output tokens) when want is set */
__attribute__((export_name("step"))) float* step(int tok,int pos,int want){
  if(tok<0||tok>=NV||pos<0||pos>=CTX)return 0; int kd=KV*HD,rep=H/KV; float sc=1/__builtin_sqrtf(HD);
  for(int i=0;i<D;i++)x[i]=emb[tok*D+i]*semb[tok*(D/G)+i/G];
  for(int l=0;l<L;l++){
    rms(xb,x,nrm+l*2*D); quant(xb,D); mul(q,wq+l*D*D,sq+l*D*(D/G),D,D); mul(k,wk+l*D*kd,sk+l*kd*(D/G),D,kd); mul(v,wv+l*D*kd,sv+l*kd*(D/G),D,kd);
    float*K=kc+l*CTX*kd,*V=vc+l*CTX*kd; for(int h=0;h<KV;h++)rot(k+h*HD,pos); for(int i=0;i<kd;i++){K[pos*kd+i]=k[i];V[pos*kd+i]=v[i];}
    for(int h=0;h<H;h++){ float*Q=q+h*HD; rot(Q,pos); int o=h/rep*HD; float mx=-1e30f;
      for(int t=0;t<=pos;t++){ v128_t s=wasm_f32x4_splat(0); float*Kt=K+t*kd+o; for(int i=0;i<HD;i+=4)s=wasm_f32x4_add(s,wasm_f32x4_mul(wasm_v128_load(Q+i),wasm_v128_load(Kt+i))); att[t]=hs(s)*sc; if(att[t]>mx)mx=att[t]; }
      float z=0; for(int t=0;t<=pos;t++){att[t]=expf_(att[t]-mx); z+=att[t];} z=1/z; float*O=xb+h*HD; for(int i=0;i<HD;i++)O[i]=0;
      for(int t=0;t<=pos;t++){ v128_t a=wasm_f32x4_splat(att[t]*z); float*Vt=V+t*kd+o; for(int i=0;i<HD;i+=4)wasm_v128_store(O+i,wasm_f32x4_add(wasm_v128_load(O+i),wasm_f32x4_mul(a,wasm_v128_load(Vt+i)))); } }
    quant(xb,D); mul(q,wo+l*D*D,so+l*D*(D/G),D,D); add(x,q);
    rms(xb,x,nrm+l*2*D+D); quant(xb,D); mul(hg,wg+l*D*FF,sg+l*FF*(D/G),D,FF); mul(hu,wu+l*D*FF,su+l*FF*(D/G),D,FF);
    for(int i=0;i<FF;i++)hg[i]=hg[i]/(1+expf_(-hg[i]))*hu[i]; quant(hg,FF); mul(q,wd+l*D*FF,sd+l*D*(FF/G),FF,D); add(x,q); }
  if(!want)return logits; rms(xb,x,nrm+2*L*D); quant(xb,D); for(int i=0;i<NO;i++)logits[i]=dot(emb+outs[i]*D,semb+outs[i]*(D/G),D); return logits; }
