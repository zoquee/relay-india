import * as T from "three";
const vtx = `varying vec2 uv0;
void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`;
// Scene colours remain linear until the final output transform. Clamp the UV
// at each quadrant so filtering never pulls in a neighbouring dish.
export function composite(source: T.Texture, food: T.Texture) {
  const material = new T.ShaderMaterial({
    uniforms: {
      frame: { value: source },
      atlas: { value: food },
      progress: { value: 0 },
      time: { value: 0 },
      pointer: { value: new T.Vector2() },
      aspect: { value: 1 },
      shine: { value: 0 },
      turn: { value: 0 },
    },
    vertexShader: vtx,
    depthTest: false,
    depthWrite: false,
    fragmentShader: `
 varying vec2 uv0;
 uniform sampler2D frame,atlas;
 uniform float progress,time,aspect,shine,turn;
 uniform vec2 pointer;
 vec3 film(float v){return .94+.14*cos(6.283*(v+vec3(.0,.33,.67)));}
 vec3 meal(vec2 uv,float i){
 vec2 cell=vec2(mod(i,2.),1.-floor(i*.5));
 return texture2D(atlas,cell*.5+.25+clamp(uv,vec2(-.49),vec2(.49))*.48).rgb;
 }
 void main(){
 float p=progress;
 vec2 axes=vec2(aspect,1.);
 vec2 q=(uv0-.5)*axes;
 float detail=smoothstep(.51,.551,p)*(1.-smoothstep(.68,.714,p));
 float food=smoothstep(.7,.76,p)-smoothstep(.86,.9,p);
 vec2 centre=vec2(sin(p*48.)*.096,mix(.198,-.17,smoothstep(.53,.67,p)))+vec2(pointer.x,-pointer.y)*.106;
 centre=mix(centre,vec2(.0),food);
 vec2 rel=q-centre;
 float radius=max(.001,.164*detail+min(.437,aspect*.435)*food);
 float d=length(rel)*(1.+.029*sin(atan(rel.y,rel.x)*3.+time*1.2));
 vec2 radial=rel/max(d,.0001);
 float glass=(1.-smoothstep(radius-.004,radius+.002,d))*detail;
 float rim=pow(clamp(d/radius,0.,1.),8.)*glass;
 float ring=length(q)+.005*sin(30.*q.y+time)+.009*sin(17.*q.x-time);
 float wave=exp(-100.*abs(ring-radius))*step(.002,food);
 vec2 ray=uv0-(.335*rel*glass+radial*.013*rim+radial*.013*wave)/axes;
 vec4 col=texture2D(frame,ray);
 if(detail>.001){
  col.r=texture2D(frame,ray+radial*.004*rim).r;
  col.b=texture2D(frame,ray-radial*.004*rim).b;
  col.rgb*=mix(vec3(1.),vec3(1.36,1.4,1.46),rim);
  float fres=pow(max(.0,dot(radial,normalize(vec2(-1.,1.)))),5.);
  col=mix(col,vec4(.95,1.,1.,1.),rim*(.21+.58*fres));
 }
 if(shine>.001&&col.a>.5){
   float spec=smoothstep(.28,.98,col.g);
   col.rgb*=mix(vec3(1.),film(q.x*1.25+q.y+.13*time),spec*shine);
 }
 if(food>.001){
   float n=clamp((p-.754)/.103,0.,.9999)*3.;
   float phase=fract(n);
   float angle=turn+.03*sin(time*.8);
   vec2 coord=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*q*1.025;
   float level=1.22*phase-.61;
   float height=coord.y+.022*sin(coord.x*17.+time)+.013*cos(coord.x*32.-time*2.);
   float front=exp(-75.*abs(height-level));
   coord.y+=.023*front;
   vec3 a=meal(coord,floor(n)),b=meal(coord,floor(n)+1.);
   vec3 dish=mix(a,b,smoothstep(-.012,.012,level-height));
   dish*=mix(vec3(1.),film(2.*coord.x+time*.18)*1.52,front*clamp(length(a-b),0.,1.));
   float fill=1.-smoothstep(radius-.015,radius+.003,ring);
   vec3 edge=mix(vec3(.035),vec3(1.),.5+.5*sin(22.*atan(q.y,q.x)+ring*490.));
   if(ring>radius-.036)dish=edge*film(ring);
   col=mix(col,vec4(dish,1.),fill*smoothstep(.0,.1,food));
 }
 if(col.a>0.)col.rgb=clamp(col.rgb/col.a,0.,1.);
 gl_FragColor=col;
 #include <colorspace_fragment>
 gl_FragColor.rgb*=gl_FragColor.a;
 }`,
  });
  const screen = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  screen.frustumCulled = false;
  return screen;
}

export function metalPool() {
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, amplitude: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 uv0;
 void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 uv0;uniform float time,amplitude;
 void main(){
 vec2 q=uv0*2.-1.;float a=atan(q.y,q.x);
 float d=length(q)+.038*sin(a*3.+time*.51)+.019*cos(a*5.-time*.44);
 float band=sin(57.*d-2.4*time)*.024;
 float h=smoothstep(.64,.95,d)+band;
 vec3 s=mix(vec3(.16,.184,.15),vec3(.94,.98,.92),.5+.5*cos(8.*a+17.*h+time*.1));
 s*=.89+.13*cos(d*9.+a+vec3(.0,2.,4.));
 float op=(1.-smoothstep(.879,.919,d))*(.26+.72*amplitude+.29*smoothstep(.64,.94,d));
 gl_FragColor=vec4(s,op);
 }`,
  });
  return new T.Mesh(new T.PlaneGeometry(3.97, 0.625), material);
}

// A gingham lunch wrap. Each side follows a cylindrical roll at the opening
// edge. The centre seam starts at the top and travels down as the fabric parts.
export function cloth() {
  const mat = new T.ShaderMaterial({
    uniforms: {
      peel: { value: 0 },
      clock: { value: 0 },
      cursor: { value: new T.Vector2() },
    },
    side: T.DoubleSide,
    transparent: true,
    vertexShader: `uniform float peel,clock;uniform vec2 cursor;varying vec2 v;varying float light;
vec3 fold(vec2 uv){
 vec3 pos=vec3((uv-.5)*vec2(3.77,4.3),2.);
 float k=smoothstep(.0,.37,peel);
 float s=sign(uv.x-.5);
 float edge=1.55*smoothstep(.33,1.,peel)-(1.-uv.y)*.55;
 float curl=clamp(edge-abs(uv.x-.5),.0,.24);
 float angle=curl*11.;
 pos.x+=s*(3.77*curl-.3*sin(angle)+max(0.,edge-.24)*2.3);
 pos.z+=.33*(1.-cos(angle))+.035*cos(uv.y*34.)-.14*exp(-34.*dot(uv-cursor,uv-cursor));
 pos.y+=.093*sin(5.*uv.x+clock)*sin(uv.y*3.14);
 pos.y-=5.6*(1.-k);
 return pos;
}
void main(){
 v=uv;vec3 p=fold(uv);
 vec3 n=normalize(cross(fold(uv+vec2(.002,0.))-p,fold(uv+vec2(0.,.002))-p));
 light=.43+.62*abs(dot(n,normalize(vec3(-.4,.5,1.))));
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}
`,
    fragmentShader: `varying vec2 v;varying float light;uniform float peel;
void main(){
 float line=abs(v.x-.5);

 vec2 check=step(vec2(.50),fract(v*vec2(12.,14.)));
 vec3 c=mix(vec3(.54,.081,.023),vec3(.98,.83,.62),(check.x+check.y)*.425);
 c*=.96+.033*sin(1154.*v.x)*sin(1265.*v.y);
 if(line<.022)c=vec3(.16,.041,.02);
 if(line<.010&&fract(v.y*98.)<.71)c=vec3(.83,.7,.54);
 if(abs(v.y-.56)<.086&&abs(v.x-.267)<.167){
  c=vec3(.97,.895,.71);
  if(abs(abs(v.y-.56)-.074)<.002&&fract(v.x*90.)<.55)c=vec3(.34,.118,.049);
  vec2 p=(v-vec2(.267,.56))*vec2(1.,1.14);
  if(length(p)<.052&&(p.y<-.004||p.y>.003&&abs(p.x)>.003))c=vec3(.72,.09,.01);
 }
 gl_FragColor=vec4(c*light,1.-smoothstep(.85,1.,peel));
}`,
  });
  const geometry = new T.PlaneGeometry(1, 1, 219, 140);
  geometry.setIndex(
    Array.from(geometry.index!.array).filter(
      (_, i) => Math.floor(i / 6) % 219 !== 109,
    ),
  );
  return new T.Mesh(geometry, mat);
}
