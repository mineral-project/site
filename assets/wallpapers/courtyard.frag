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
   
   vec3 illustrate(vec2 p){
     vec3 color=texture(base,uv).rgb;
     if(p.x<739.0 && p.y<604.0){
       float wind=sin(phase*3.0)+0.4*sin(phase*7.0)+0.23*sin(phase*13.0);
       vec2 tip=p*0.001;
       vec2 a=p+vec2(-tip.y,tip.x)*(wind*17.0+6.0*cos(phase+p.x*0.02));
       vec2 b=p+vec2(-tip.y,tip.x)*(wind*11.0+10.0*sin(phase*5.0+p.y*0.013));
       float first=texture(layer,a/size).a;
       float second=texture(layer,(max(b,vec2(0.0))+vec2(836.0,0.0))/size).a;
       float shade=1.0-(1.0-first*0.65)*(1.0-second*0.52);
       color=mix(color,vec3(0.54,0.31,0.45),shade);
     }
     float plaster=clouds(p*0.23)*0.034+clouds(p*0.036)*0.035-0.0345;
     color+=plaster*(1.0-smoothstep(0.64,0.97,color.b));
     return color;
   }
   void main(){
     vec3 color=illustrate(uv*size);
     vec3 h=fract(gl_FragCoord.xyx*vec3(0.1031,0.1030,0.0973));
     h+=dot(h,h.yzx+33.33);
     float grain=fract((h.x+h.y)*h.z)-0.5;
     pixel=vec4(color+grain*0.056,1.0);
   }
