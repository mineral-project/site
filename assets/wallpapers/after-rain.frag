#version 300 es
// Exported from the design by tools/export.py. Do not edit by hand.
   precision highp float;
   in vec2 uv;
   out vec4 pixel;
   uniform sampler2D shore, moving;
   uniform vec2 boat, birds[7];
   uniform vec3 waterColors[2];
   uniform float phase, sunX;
   const int scene=1;
   const vec2 size=vec2(1200.0,820.0);
   const float tau=6.28318530718;

   vec3 over(vec4 front,vec3 back){
     return front.rgb+(1.0-front.a)*back;
   }

   // The flock crosses the frame once. Wrap the sampling point so wings
   // leave and re-enter at opposite edges without a jump at the loop seam.
   vec3 flight(vec2 p,vec3 sky){
     p.x=mod(p.x-1200.0*phase/tau,1200.0);
     p.y-=10.0*sin(phase*2.0)+6.0*sin(phase*3.0+p.x*0.013);
     for(int i=0;i<7;i++){
       vec2 d=p-birds[i];
       if(abs(d.x)<16.0 && abs(d.y)<16.0){
         float wing=sin(phase*(38.0+float(i))+float(i)*1.6);
         p.y+=smoothstep(0.0,10.0,abs(d.x))*wing*2.5;
         break;
       }
     }
     return over(texture(moving,p/size),sky);
   }

   // Sparse, foreshortened rings expand and fade before the next drop.
   float rain(vec2 p){
     vec2 grid=p/vec2(104.0,49.0);
     vec2 cell=floor(grid);
     float seed=fract(52.982*fract(dot(cell,vec2(0.06711,0.00584))));
     float time=phase*8.0/tau+seed;
     float age=fract(time)*4.0;
     if(age>=1.0)return 0.0;
     vec2 center=0.5+0.21*sin(seed*vec2(32.0,53.0)+floor(time)*tau/8.0);
     float distanceToRing=length((fract(grid)-center)*vec2(104.0,171.0))-26.0*sqrt(age);
     return (1.0-smoothstep(0.3,2.2,abs(distanceToRing)))*sin(age*3.141593);
   }

   vec3 crossing(vec2 p){
     float depth=clamp((p.y-501.0)/319.0,0.0,1.0);
     float swell=sin(p.y*0.071+8.0*phase)+0.45*sin(p.y*0.14-13.0*phase);
     float ripple=sin(p.x*0.026+p.y*0.15-10.0*phase);
     vec2 current=vec2((1.0+4.0*depth)*swell,depth*ripple*0.9);
     vec3 water=texture(moving,(p+current)/size).rgb;

     // Compare with the underlying gradient to light only the painted strokes.
     vec3 base=mix(waterColors[0],waterColors[1],depth);
     float stroke=smoothstep(0.02,0.2,dot(water-base,vec3(0.3333)));
     float offset=(p.x-sunX-14.0*swell)/(38.0+depth*78.0);
     float sparkle=sin(p.x*0.052+2.35*p.y+phase*15.0);
     float glint=exp(-offset*offset)*(0.08+stroke*(0.62+0.38*sparkle));
     vec3 light=scene==2?vec3(1.0,0.62,0.23):vec3(1.0,0.93,0.74);
     water+=light*glint*(scene==2?0.38:0.16);
     if(scene==1)water+=vec3(0.11,0.14,0.16)*rain(p)*smoothstep(0.0,0.2,depth);

     // Rotate about the waterline. Only the reflection breaks into ripples.
     float bob=sin(phase*12.0)+0.45*sin(phase*19.0);
     vec2 d=p-boat-vec2(10.0*sin(phase),1.65*bob);
     float roll=0.019*sin(phase*7.0)+0.008*sin(phase*13.0);
     d=mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*d;
     if(abs(d.x)<75.0 && d.y>-120.0 && d.y<73.0){
       d.x+=smoothstep(6.0,40.0,d.y)*swell*4.0;
       water=over(texture(moving,(d+vec2(boat.x,420.0))/size),water);
     }
     return water;
   }

   void main(){
     vec2 p=uv*size;
     vec4 land=texture(shore,uv);
     vec3 color=land.rgb;
     if(p.y<260.0)color=flight(p,color);
     if(p.y>498.0 && land.a<1.0)color=over(land,crossing(p));
     // Keep fine paper grain stationary, including over moving reflections.
     vec3 h=fract(gl_FragCoord.xyx*vec3(0.1031,0.1030,0.0973));
     h+=dot(h,h.yzx+33.33);
     float grain=fract((h.x+h.y)*h.z)-0.5;
     pixel=vec4(color+grain*(16.0/255.0),1.0);
   }
