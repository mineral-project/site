#version 300 es
// Exported from the design by tools/export.py. Do not edit by hand.
   precision highp float;
   in vec2 uv;
   out vec4 pixel;
   uniform sampler2D base, layer, field;
   uniform float phase;
   const float tau=6.28318530718;
   const vec2 size=vec2(1672.0,940.5);

   vec3 over(vec4 front,vec3 back){
     return front.rgb+(1.0-front.a)*back;
   }
   float noiseAt(vec2 p){
     return texture(field,p/256.0).r;
   }
   float clouds(vec2 p){
     return 0.58*noiseAt(p)+0.28*noiseAt(p*2.13)+0.14*noiseAt(p*4.57);
   }
   
   float drift(vec2 p,float speed){
     float t=phase/tau;
     vec2 wind=vec2(speed,0.0);
     return mix(clouds(p-t*wind),clouds(p+(1.0-t)*wind),smoothstep(0.0,1.0,t));
   }

   vec3 atmosphere(vec2 d){
     float z=sqrt(max(0.0,1.0-dot(d,d)));
     float lat=dot(d,vec2(0.35,0.92))+0.19*z;
     float lon=atan(d.x,z+0.0001);
     vec2 coord=vec2(lon*3.0,lat*36.0);
     float eddy=drift(coord,9.4)-0.5;
     float jet=drift(vec2(coord.x*2.0,lat*96.0+eddy*2.5),21.0)-0.5;
     float b=lat+0.065*eddy+0.016*jet+0.018*sin(10.0*lon-5.0*phase+eddy*3.0);
     vec3 bands=vec3(0.31,0.65,0.61);
     bands=mix(bands,vec3(0.22,0.52,0.59),smoothstep(-0.88,-0.82,b));
     bands=mix(bands,vec3(0.60,0.77,0.64),smoothstep(-0.792,-0.786,b));
     bands=mix(bands,vec3(0.94,0.86,0.65),smoothstep(-0.746,-0.72,b));
     bands=mix(bands,vec3(0.31,0.65,0.54),smoothstep(-0.666,-0.661,b));
     bands=mix(bands,vec3(0.86,0.82,0.62),smoothstep(-0.61,-0.559,b));
     bands=mix(bands,vec3(0.21,0.52,0.60),smoothstep(-0.544,-0.54,b));
     bands=mix(bands,vec3(0.35,0.68,0.59),smoothstep(-0.448,-0.44,b));
     bands=mix(bands,vec3(0.08,0.34,0.43),smoothstep(-0.36,-0.27,b));
     bands+=0.096*jet+0.086*eddy+0.042*noiseAt(vec2(b*770.0,12.0));
     float sun=dot(d,vec2(-0.74,-0.72))-0.315*z;
     vec3 night=vec3(0.019,0.125,0.178);
     vec3 color=mix(night,bands,smoothstep(-0.08,0.87,sun));
     float rim=exp(-z*4.4)*smoothstep(-0.12,0.83,sun);
     color=mix(color,vec3(1.0,0.93,0.72),smoothstep(0.74,1.12,sun+rim*0.48));
     return color+vec3(0.12,0.16,0.14)*rim;
   }

   vec3 rings(vec2 p,vec3 sky,float planet){
     // Inclined ellipses share their center. The far arc is occluded by
     // the globe and the near arc crosses in front of the atmosphere.
     vec2 v=p-vec2(974.0,390.0);
     vec2 q=vec2(dot(v,vec2(0.962,-0.273)),dot(v,vec2(0.273,0.962)));
     q.y*=10.2;
     float r=length(q);
     float aa=max(fwidth(r),0.5);
     float edge=smoothstep(660.0-aa,660.0+aa,r)*(1.0-smoothstep(1070.0-aa,1070.0+aa,r));
     if(edge==0.0)return sky;
     vec3 ice=vec3(0.32,0.67,0.65);
     vec3 cream=vec3(1.0,0.93,0.69);
     vec3 rock=mix(vec3(0.16,0.39,0.43),ice,smoothstep(670.0,782.0,r));
     rock=mix(rock,cream,smoothstep(746.0,929.0,r));
     rock+=0.10*smoothstep(725.0-aa,725.0+aa,r);
     rock-=0.07*smoothstep(861.0-aa,861.0+aa,r);
     rock=mix(rock,ice,smoothstep(950.0,1022.0,r));
     rock+=0.055*(noiseAt(vec2(r*0.098,9.0))-0.5)+0.028*sin(r*0.49)/(1.0+aa*0.37);
     float angle=atan(q.y,q.x);
     float glint=cos(angle*2.0+3.0*phase);
     rock+=vec3(0.16,0.109,0.05)*pow(max(0.0,glint),6.0);
     // A narrower sweep catches the inner ice first, then the outer ring.
     float gleam=cos(angle+2.0*phase-4.68+0.00042*(r-850.0));
     float nearArc=smoothstep(0.0,0.32,q.y/r);
     rock+=vec3(0.38,0.30,0.19)*pow(max(0.0,gleam),46.0)*nearArc;
     rock*=0.56+0.44*smoothstep(-300.0,430.0,q.y);
     float gap=1.0-smoothstep(6.0-aa*0.5,6.0+aa*0.5,abs(r-956.0));
     float dust=smoothstep(655.0,782.0,r)*0.42+0.56;
     if(q.y<0.0)edge*=1.0-planet;
     return mix(sky,rock,edge*dust*(1.0-gap));
   }
   vec3 illustrate(vec2 p){
     vec4 ground=texture(base,uv);
     if(ground.a==1.0 && p.y>716.0)return ground.rgb;
     // As the planet rises, the line of sight tilts. Project the rings
     // and cloud bands together, keeping the ice and stars stationary.
     vec2 center=vec2(1114.0,665.0);
     vec2 view=p+vec2(0.0,21.0*sin(phase));
     float tilt=0.054*sin(2.0*phase);
     float s=sin(tilt),c=cos(tilt)-1.0;
     view+=mat2(c,-s,s,c)*(view-center);
     vec2 d=(view-center)/614.0;
     float radius=length(d);
     float aa=fwidth(radius)*0.55;
     float disk=1.0-smoothstep(1.0-aa,1.0+aa,radius);
     vec3 sky=mix(vec3(0.006,0.109,0.162),vec3(0.024,0.18,0.24),p.y/740.0);
     sky+=exp(-abs(radius-1.0)*24.0)*vec3(0.035,0.105,0.1);
     if(disk>0.0)sky=mix(sky,atmosphere(d),disk);
     return over(ground,rings(view,sky,disk));
   }
   void main(){
     vec3 color=illustrate(uv*size);
     vec3 h=fract(gl_FragCoord.xyx*vec3(0.1031,0.1030,0.0973));
     h+=dot(h,h.yzx+33.33);
     float grain=fract((h.x+h.y)*h.z)-0.5;
     pixel=vec4(color+grain*0.056,1.0);
   }
