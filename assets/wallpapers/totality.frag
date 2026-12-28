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

   // Each prominence is a small loop rising from the limb. Local coordinates
   // keep its footpoints anchored as the upper part slowly changes shape.
   float prominence(vec2 p,vec2 axis,float scale,float t){
     vec2 d=vec2(dot(p,axis)-92.0,dot(p,vec2(-axis.y,axis.x)))/scale;
     d.x-=sin(t)*2.0+1.5*sin(d.y*0.43+t);
     d.y+=sin(0.52*d.x+2.0*t);
     float loop=abs(length(d)-17.0);
     return exp(-0.5*loop)+0.34*exp(-0.13*loop);
   }
   vec3 illustrate(vec2 p){
     vec3 sky=texture(base,uv).rgb;
     vec2 v=p-vec2(587.0,290.0);
     float r=length(v);
     float d=r-92.0;
     float aa=max(fwidth(r)*0.56,0.3);
     if(d>347.0)return sky;
     vec2 dir=v/max(r,0.01);
     float t=phase*2.0;
     vec2 wind=vec2(cos(t),sin(t));
     float h=max(0.0,d);
     // The same point on the rim leads the bright arc, nearby streamers
     // and the bead of direct sunlight. The opening frame is total eclipse.
     float a=-0.846-0.99*sin(t)-0.385*(1.0-cos(t));
     vec2 sun=vec2(cos(a),sin(a));
     float reveal=0.5-0.5*cos(3.0*phase);
     float alignment=max(0.0,dot(dir,sun));
     float arc=reveal*pow(alignment,5.0);
     // Sample along directions instead of angle to avoid a seam. Broad
     // streamers bend, finer strands shear and fan out as they rise.
     if(d>0.0){
       float zone=clouds(dir*4.7+0.29*wind);
       vec2 bend=dir+vec2(-dir.y,dir.x)*(
         (drift(dir*5.0+vec2(h*0.023,0.0)+wind*0.61,12.0)-0.5)*0.27+
         (drift(v*0.063+wind*0.85,7.0)-0.5)*0.056);
       float rays=clouds(bend*23.0+wind*0.32);
       float fine=clouds(bend*97.0+wind*0.93);
       float decay=exp(-h/(18.0+zone*zone*110.0+21.0*dir.x*dir.x+54.0*arc));
       float brush=(0.09+0.47*rays*rays+0.29*fine*fine)*decay;
       brush*=1.0+1.45*arc+0.33*reveal;
       sky+=vec3(1.0,0.72,0.38)*brush*(1.0-smoothstep(212.0,347.0,h));
       if(h<55.0){
         float flare=prominence(v,vec2(-0.922,-0.387),1.21,t)+
           prominence(v,vec2(-0.692,0.722),1.06,3.0*t)+
           prominence(v,vec2(0.756,0.655),0.87,2.0*t);
         sky+=vec3(0.99,0.24,0.06)*flare;
       }
     }
     vec3 disk=vec3(0.155,0.101,0.118)+vec3(0.09,0.055,0.024)*exp(-abs(d)*0.14);
     vec3 color=mix(disk,sky,smoothstep(-aa,aa,d));
     color+=vec3(1.0,0.66,0.32)*exp(-abs(d)*0.105)*0.45;
     color+=vec3(1.35,1.11,0.88)*(1.0-smoothstep(1.0-aa,1.65+aa,abs(d)));
     float edge=1.0-smoothstep(0.0,1.0+6.0*arc,h);
     color+=vec3(1.0,0.74,0.35)*arc*(1.5*edge+0.55*exp(-h/32.0))*step(0.0,d);
     vec2 bead=v-92.0*sun;
     float flash=1.31+0.24*cos(2.0*t)+0.07*sin(5.0*t)+0.43*reveal;
     color+=vec3(1.0,0.73,0.32)*flash*(exp(-length(bead)/(16.5+9.0*reveal))+
       0.28*exp(-length(bead*vec2(0.046,0.55)))+exp(-length(bead)/5.0));
     return color;
   }
   void main(){
     vec3 color=illustrate(uv*size);
     vec3 h=fract(gl_FragCoord.xyx*vec3(0.1031,0.1030,0.0973));
     h+=dot(h,h.yzx+33.33);
     float grain=fract((h.x+h.y)*h.z)-0.5;
     pixel=vec4(color+grain*0.056,1.0);
   }
