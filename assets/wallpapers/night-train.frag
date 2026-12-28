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
   
   float mist(vec2 p,float t){
     vec2 drift=vec2(1.3*sin(t),0.47*cos(t));
     return clouds(p*vec2(0.009,0.042)+drift);
   }
   vec3 illustrate(vec2 p){
     vec3 color=texture(base,uv).rgb;
     vec4 front=texture(layer,uv);
     if(p.y<60.0)front=vec4(0.0);
     float light=smoothstep(292.0,615.0,p.y);
     if(p.y>292.0){
       float fog=mist(p,phase);
       color=mix(color,vec3(0.76,0.76,1.0),light*(0.02+0.46*fog*fog));
     }
     if(abs(p.y-411.0)<26.0){
       float x=mod(964.0+phase*1740.0/tau+195.0,1740.0)-195.0;
       vec2 car=p-vec2(x,397.0);
       if(car.x>0.0 && car.x<275.0 && car.y>0.0 && car.y<25.0){
         vec4 train=texture(layer,car/size);
         color=over(train,color);
       }
       vec2 beam=car-vec2(265.0,15.0);
       color+=vec3(1.0,0.7,0.29)*exp(-length(beam*vec2(0.18,0.37)))*0.76;
     }
     color=over(front,color);
     if(p.y>462.0){
       float bed=p.y-(819.0-abs(p.x-928.0)*0.25);
       float veil=exp(-bed*bed/4400.0)*(0.12+0.30*mist(p,phase+2.4));
       color=mix(color,vec3(0.65,0.69,0.99),veil*smoothstep(0.19,0.32,color.b));
     }
     return color;
   }
   void main(){
     vec3 color=illustrate(uv*size);
     vec3 h=fract(gl_FragCoord.xyx*vec3(0.1031,0.1030,0.0973));
     h+=dot(h,h.yzx+33.33);
     float grain=fract((h.x+h.y)*h.z)-0.5;
     pixel=vec4(color+grain*0.056,1.0);
   }
