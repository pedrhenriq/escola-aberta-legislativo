#!/usr/bin/env python3
"""Renderiza a animação da spec (Gerador de Animação da escola) com Pillow + ffmpeg.
Uso: renderizar.py <pasta-da-campanha>   → saida/<codigo>-<formato>.mp4 e saida/contato-<formato>.png"""
import json, os, subprocess, sys, math
from PIL import Image, ImageDraw, ImageFont
AQUI=os.path.dirname(os.path.abspath(__file__))
FONTE=os.path.join(AQUI,'fontes','Archivo-Variable.ttf')
FPS=30
def fonte(px,peso=600,largura=100):
    f=ImageFont.truetype(FONTE,px);f.set_variation_by_axes([peso,largura]);return f
def ease(x): x=min(max(x,0.0),1.0);return 1-(1-x)**3
def seg(t,a,b): return ease((t-a)/max(b-a,1e-6))
def hexrgb(h): h=h.lstrip('#');return tuple(int(h[i:i+2],16) for i in (0,2,4))
def lum(c): 
    f=lambda v: (v/255/12.92) if v/255<=.03928 else ((v/255+.055)/1.055)**2.4
    return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])
def wrap(d,txt,f,maxw):
    out=[];cur=''
    for w in txt.split():
        t=(cur+' '+w).strip()
        if d.textlength(t,font=f)>maxw and cur: out.append(cur);cur=w
        else: cur=t
    if cur: out.append(cur)
    return out
def mixa(c,a,k): return tuple(int(c[i]*(1-k)+a[i]*k) for i in range(3))

class Cena:
    def __init__(s,spec,fmt):
        s.S=spec;s.w,s.h=fmt['w'],fmt['h'];s.nome=fmt['nome']
        C=spec['cores'];s.cor=hexrgb(C['principal']);s.cor2=hexrgb(C['apoio']);s.fundo=hexrgb(C['fundo']);s.tinta=hexrgb(C['tinta'])
        s.branco=(255,255,255);s.onCor=s.tinta if lum(s.cor)>0.3 else s.branco;s.onCor2=s.tinta if lum(s.cor2)>0.3 else s.branco
        s.M=72;s.top=270 if s.nome=='story' else 0;s.bot=320 if s.nome=='story' else 0   # zonas seguras
        s.cn=spec['conteudo'];s.mov=spec['movimento']['nome'];s.dur=float(spec['duracao'])
        s.legs=spec.get('legendas',[]);s.cenas={c['cena']:(c['inicio'],c['fim']) for c in spec.get('cenas',[])}
        s.fT=fonte(84 if s.w==1080 else 84,800);s.fC=fonte(34,500);s.fM=fonte(40,500);s.fB=fonte(40,800);s.fL=fonte(36,500);s.fA=fonte(26,500)
    def t_tit(s): return s.cenas.get('Título linha a linha',(1.2,3.6))[0]
    def t_meta(s): return s.cenas.get('Data, horário e local',(3.6,6.0))[0]
    def t_cta(s): return s.cenas.get('Chamada final e link',(6.0,8.4))[0]
    def texto(s,d,xy,txt,f,cor,k=1.0,bg=None):
        if k<=0: return
        c=mixa(bg or s.fundo,cor,k);d.text(xy,txt,font=f,fill=c)
    def ftit(s,d,maxw):
        f=s.fT;lh=96
        if len(wrap(d,s.cn['titulo'],f,maxw))>2: f=fonte(72,800);lh=84
        return f,lh,len(wrap(d,s.cn['titulo'],f,maxw))
    def titulo(s,d,x,y,maxw,cor,bg,t,desloc=40):
        f,lh,n=s.ftit(d,maxw)
        for i,ln in enumerate(wrap(d,s.cn['titulo'],f,maxw)):
            k=seg(t,s.t_tit()+i*0.25,s.t_tit()+0.5+i*0.25)
            s.texto(d,(x+(1-k)*desloc,y+i*lh),ln,f,cor,k,bg)
        return y+lh*n
    def meta(s,d,x,y,cor,bg,t):
        for i,m in enumerate(s.cn.get('meta',[])):
            k=seg(t,s.t_meta()+i*0.2,s.t_meta()+0.5+i*0.2);s.texto(d,(x,y+i*58+(1-k)*20),m,s.fM,cor,k,bg)
        return y+58*len(s.cn.get('meta',[]))
    def cta(s,d,x,y,t,bg):
        k=seg(t,s.t_cta(),s.t_cta()+0.6);bw,bh=560,92;fim=y+bh+(70 if s.cn.get('link') else 0)
        if k<=0: return fim
        d.rectangle([x,y,x+bw*k,y+bh],fill=s.cor2)
        if k>0.6: d.text((x+28,y+22),s.cn.get('cta',''),font=s.fB,fill=s.onCor2)
        if s.cn.get('link'): s.texto(d,(x,y+bh+30),s.cn['link'],s.fM,s.onCor if bg==s.cor else s.tinta,k,bg)
        return fim
    def legenda(s,d,t):
        L=next((l for l in s.legs if l[0]<=t<l[1]),None)
        if not L: return
        ls=wrap(d,L[2],s.fL,s.w-2*s.M-60)[:2];bh=len(ls)*48+36;by=s.h-s.bot-s.M-bh+20
        ov=Image.new('RGBA',(s.w-2*s.M+40,bh),(28,30,43,235));d._image.paste(ov,(s.M-20,by),ov)
        for i,x in enumerate(ls): d.text((s.M+10,by+16+i*48),x,font=s.fL,fill=s.branco)
    def assinatura(s,d,y,cor,bg,t): s.texto(d,(s.M,y),s.cn.get('assinatura',''),s.fA,cor,seg(t,0.9,1.4),bg)
    def frame(s,t):
        im=Image.new('RGB',(s.w,s.h),s.fundo);d=ImageDraw.Draw(im);d._image=im
        M,w,h,top=s.M,s.w,s.h,s.top
        if s.mov=='tarja':
            f,lh,nl=s.ftit(d,w-2*M);tfim=top+M+190+lh*nl+60
            th=h-tfim;ty=h-th*seg(t,0,0.7);d.rectangle([0,ty,w,h],fill=s.cor)
            for i in range(3):
                k=seg(t,0.5+i*0.12,1.1+i*0.12);bw=w*(0.36-i*0.08)*k
                if bw>0: d.rectangle([w-bw,top+M+i*34,w,top+M+i*34+20],fill=s.cor2)
            s.texto(d,(M,top+M+125),s.cn.get('chapeu','').upper(),s.fC,s.tinta,seg(t,0.9,1.3))
            s.titulo(d,M,top+M+190,w-2*M,s.tinta,s.fundo,t)
            y=s.meta(d,M,ty+70,s.onCor,s.cor,t);fim=s.cta(d,M,y+36,t,s.cor);s.assinatura(d,max(h-s.bot-M-215,fim+40),s.onCor,s.cor,t)
        elif s.mov=='linhas':
            d.rectangle([0,0,w,h],fill=s.cor)
            k=seg(t,0.2,0.8);d.rectangle([M,top+M,M+(w-2*M)*k,top+M+12],fill=s.cor2)
            s.texto(d,(M,top+M+60),s.cn.get('chapeu','').upper(),s.fC,s.onCor,seg(t,0.7,1.1),s.cor)
            y=s.titulo(d,M,top+M+130,w-2*M,s.onCor,s.cor,t,desloc=-60)
            y=s.meta(d,M,y+40,s.onCor,s.cor,t)
            kc=seg(t,s.t_cta(),s.t_cta()+0.5);pisc=1.0 if (t-s.t_cta())>0.9 else (1.0 if int((t-s.t_cta())*6)%2==0 else 0.3)
            if kc>0:
                d.rectangle([M,y+50,M+560,y+142],fill=mixa(s.cor,s.cor2,kc*pisc));
                if kc>0.6: d.text((M+28,y+72),s.cn.get('cta',''),font=s.fB,fill=s.onCor2)
                if s.cn.get('link'): s.texto(d,(M,y+172),s.cn['link'],s.fM,s.onCor,kc,s.cor)
            s.assinatura(d,h-s.bot-M-215,s.onCor,s.cor,t)
        else:  # barras
            n=7
            for i in range(n):
                k=seg(t,0.1+i*0.1,0.7+i*0.1);bw=(w-2*M)*(0.55+0.45*math.sin(i*1.3))*k;yy=top+M+i*44
                d.rectangle([w-M-bw,yy,w-M,yy+28],fill=s.cor if i%2==0 else s.cor2)
            y0=top+M+n*44+60
            s.texto(d,(M,y0),s.cn.get('chapeu','').upper(),s.fC,s.tinta,seg(t,0.9,1.3))
            y=s.titulo(d,M,y0+70,w-2*M,s.tinta,s.fundo,t)
            by=h-s.bot-M-420;d.rectangle([0,by-40,w,h],fill=mixa(s.fundo,s.cor,seg(t,s.t_meta()-0.4,s.t_meta())))
            y=s.meta(d,M,by+20,s.onCor,s.cor,t);s.cta(d,M,by+220,t,s.cor);s.assinatura(d,h-s.bot-M-215,s.onCor,s.cor,t)
        s.legenda(d,t);return im

def audio_cmd(pasta,dur):
    voz=os.path.join(pasta,'narracao.wav');tr=os.path.join(pasta,'trilha.wav');ins=[];fl=[];lbl=[]
    if os.path.exists(tr):
        ins+=['-i',tr];k=len(ins)//2;fl.append(f'[{k}]volume=-18dB,afade=t=in:d=1,afade=t=out:st={max(dur-1.5,0):.2f}:d=1.5[tr]');lbl.append('[tr]')
    if os.path.exists(voz):
        ins+=['-i',voz];k=len(ins)//2;fl.append(f'[{k}]aresample=44100,volume=-3dB[vz]');lbl.append('[vz]')
    if not ins: return ['-f','lavfi','-i','anullsrc=r=44100:cl=mono'],None
    if len(lbl)>1: fl.append(''.join(lbl)+f'amix=inputs={len(lbl)}:normalize=0[a]')
    else: fl.append(f'{lbl[0]}anull[a]')
    return ins,';'.join(fl)

def main(pasta):
    spec=json.load(open(os.path.join(pasta,'spec.json')))
    nj=os.path.join(pasta,'narracao.json')
    if os.path.exists(nj):   # realinha legendas e cenas pela voz
        N=json.load(open(nj));fr=N['frases'];ab=1.2
        spec['legendas']=[[round(a+ab,2),round(b+ab,2),tx] for a,b,tx in fr]
        spec['duracao']=round(N['duracao']+ab+1.2,1)
        c={'Título linha a linha':(ab,fr[0][1]+ab)}
        if len(fr)>2: c['Data, horário e local']=(fr[1][0]+ab,fr[-2][1]+ab)
        c['Chamada final e link']=(fr[-1][0]+ab,fr[-1][1]+ab);spec['cenas']=[{'cena':k,'inicio':v[0],'fim':v[1]} for k,v in c.items()]
    out=os.path.join(pasta,'saida');os.makedirs(out,exist_ok=True);cod=spec.get('codigo','ep');dur=float(spec['duracao']);n=int(dur*FPS)
    for fmt in spec['formatos']:
        C=Cena(spec,fmt);mp4=os.path.join(out,f"{cod}-{fmt['nome']}.mp4")
        ins,filt=audio_cmd(pasta,dur)
        cmd=['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f"{C.w}x{C.h}",'-r',str(FPS),'-i','-']+ins
        if filt: cmd+=['-filter_complex',filt,'-map','0:v','-map','[a]']
        else: cmd+=['-map','0:v','-map','1:a']
        cmd+=['-c:v','libx264','-pix_fmt','yuv420p','-crf','20','-c:a','aac','-b:a','128k','-t',str(dur),'-movflags','+faststart',mp4]
        p=subprocess.Popen(cmd,stdin=subprocess.PIPE);cont=[]
        for i in range(n):
            im=C.frame(i/FPS);p.stdin.write(im.tobytes())
            if i in (int(n*0.25),int(n*0.55),int(n*0.9)): cont.append(im.resize((360,int(360*C.h/C.w))))
        p.stdin.close();p.wait()
        sheet=Image.new('RGB',(360*3+40,cont[0].height+20),(255,255,255))
        for j,c in enumerate(cont): sheet.paste(c,(10+j*370,10))
        sheet.save(os.path.join(out,f"contato-{fmt['nome']}.png"));print('→',mp4,f'{dur:.1f}s')
    json.dump(spec,open(os.path.join(out,'spec-renderizada.json'),'w'),ensure_ascii=False,indent=1)
if __name__=='__main__': main(sys.argv[1])
