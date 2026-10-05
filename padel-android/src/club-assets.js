// Imported artwork is optional presentation. Loading failures never stop the match.
const importedClub={state:'loading',error:'',athletes:[],update:null,environmentKey:null,environmentRequest:0,environmentTarget:null,metrics:{frames:0,start:performance.now(),fps:0}};
const clubAssetURL=new URL('./club/',import.meta.url).href;
let clubAssetLabel=document.createElement('p');clubAssetLabel.id='club-asset-status';clubAssetLabel.style.cssText='font-size:11px;color:#b8cbb6;line-height:1.5';clubAssetLabel.textContent='Loading athlete and court details…';document.querySelector('[data-club-panel=locker]').appendChild(clubAssetLabel);
const assetDebug=new URLSearchParams(location.search).has('assetDebug')?document.createElement('output'):null;
if(assetDebug){assetDebug.id='asset-debug';assetDebug.style.cssText='position:fixed;right:8px;bottom:60px;z-index:100;background:#08231de8;color:white;padding:6px;font:11px monospace;pointer-events:none';document.body.appendChild(assetDebug);}
function updateClubAssets(dt){
  for(const state of importedClub.athletes){const model=state.model,show=model.assetIndex<0;model.clubAsset.visible=show;if(show)model.originalMeshes.forEach(m=>m.visible=false);if(show)importedClub.update(state,game.players[model.id],game.paused?0:dt,game.mode);}
  if(importedClub.state==='ready'&&importedClub.environmentKey!==setup.court)loadClubEnvironment(setup.court);
  if(assetDebug){const m=importedClub.metrics;m.frames++;const now=performance.now();if(now-m.start>2000){m.fps=Math.round(m.frames*1000/(now-m.start));m.frames=0;m.start=now;assetDebug.textContent=importedClub.state+' · '+m.fps+' fps · '+renderer.info.render.calls+' draws · '+Math.round(renderer.info.render.triangles/1000)+'k tris · wrist '+Math.round(Math.max(0,...importedClub.athletes.map(a=>a.handError))*1000)+'mm';}}
}
async function loadClubEnvironment(key){
  importedClub.environmentKey=key;const request=++importedClub.environmentRequest;
  // One prefiltered environment at a time, with the game's own unobstructed background.
  try{const {RGBELoader}=await import('./vendor/loaders/RGBELoader.js'),name=key==='seaside'?'venice_sunset_1k.hdr':'daylight_sky_1k.hdr',texture=await new RGBELoader().loadAsync(clubAssetURL+name);if(request!==importedClub.environmentRequest){texture.dispose();return;}const pmrem=new THREE.PMREMGenerator(renderer),target=pmrem.fromEquirectangular(texture);texture.dispose();pmrem.dispose();scene.environment=target.texture;importedClub.environmentTarget?.dispose();importedClub.environmentTarget=target;
    // Align the existing shadow-casting sun with the main lit side of each panorama.
    sun.position.set(key==='seaside'?-25:-14,key==='seaside'?9:25,12);
    for(const a of importedClub.athletes)a.skin.traverse(o=>{if(o.isMesh)o.material.envMapIntensity=key==='night'?.18:.5;});
  }catch(e){console.warn('Environment fallback:',e.message);}
}
async function loadImportedClub(){
 if(new URLSearchParams(location.search).get('assets')==='0'){importedClub.state='fallback';clubAssetLabel.textContent='Original lightweight artwork';return;}
 try{
  const [{GLTFLoader},{clone},adapter]=await Promise.all([import('./vendor/loaders/GLTFLoader.js'),import('./vendor/utils/SkeletonUtils.js'),import('./club/athlete-runtime.mjs')]),loader=new GLTFLoader(),textures=new THREE.TextureLoader();
  const glb=name=>loader.loadAsync(clubAssetURL+name+'.glb'),tex=async(name,color=false)=>{const t=await textures.loadAsync(clubAssetURL+name);t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t;};
  const athlete=await glb('athlete');importedClub.update=adapter.updateAthlete;
  for(const model of models)importedClub.athletes.push(adapter.createAthlete(THREE,clone,athlete.scene,athlete.animations,model));
  clubAssetLabel.textContent='Athlete ready · court details loading';
  const results=await Promise.allSettled([
   (async()=>{const [ball,color,normal,roughness]=await Promise.all([glb('ball'),tex('ball-color.jpg',true),tex('ball-normal.jpg'),tex('ball-roughness.jpg')]);let source;ball.scene.traverse(o=>{if(o.isMesh&&!source)source=o;});if(!source)return;ballMesh.geometry=source.geometry;ballMat.map=color;ballMat.normalMap=normal;ballMat.normalScale.set(1,-1);ballMat.roughnessMap=roughness;ballMat.metalness=0;ballMat.color.set('#ffffff');ballMat.emissiveIntensity=.24;ballMat.needsUpdate=true;ballMesh.children.filter(m=>m!==halo).forEach(m=>m.visible=false);})(),
   (async()=>{const [color,normal,arm]=await Promise.all([tex('grass-color.jpg',true),tex('grass-normal.jpg'),tex('grass-arm.jpg')]);for(const t of [color,normal,arm])t.wrapS=t.wrapT=THREE.RepeatWrapping;materials.outer.map=color;materials.outer.normalMap=normal;materials.outer.normalScale.set(.5,.5);materials.outer.roughnessMap=arm;materials.outer.aoMap=arm;materials.outer.aoMapIntensity=.5;materials.outer.metalnessMap=arm;materials.outer.metalness=0;materials.outer.needsUpdate=true;scene.traverse(m=>{if(m.isMesh&&m.material===materials.outer){const p=m.geometry.attributes.position,uv=new Float32Array(p.count*2);for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i)*.22;uv[i*2+1]=p.getZ(i)*.22;}m.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));m.geometry.setAttribute('uv1',new THREE.BufferAttribute(uv.slice(),2));}});})(),
   (async()=>{const [bench,chair]=await Promise.all([glb('bench'),glb('chair')]);const group=new THREE.Group();scene.add(group);for(const side of [-1,1]){for(const z of [-3,3]){const p=bench.scene.clone(true);p.position.set(side*7.2,0,z);p.rotation.y=-side*Math.PI/2;group.add(p);}const p=chair.scene.clone(true);p.position.set(side*6.8,0,6);p.rotation.y=side*Math.PI/2;group.add(p);}group.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});})(),
   (async()=>{const [straight,bend,dual,color,normal]=await Promise.all([glb('palm_straight'),glb('palm_bend'),glb('palm_dual'),tex('palm-color.png',true),tex('palm-normal.jpg')]);color.flipY=normal.flipY=true;const material=new THREE.MeshStandardMaterial({map:color,normalMap:normal,normalScale:new THREE.Vector2(.45,.45),alphaTest:.45,side:THREE.DoubleSide,roughness:.9,metalness:0});for(const court of ['club','seaside','night'])for(const [i,pos]of [[-8.5,-13],[8.5,-13],[-9,12],[9,12]].entries()){const p=[straight,bend,dual][i%3].scene.clone(true);p.position.set(pos[0],0,pos[1]);p.rotation.y=i*1.7;p.traverse(o=>{if(o.isMesh){o.material=material;o.castShadow=o.receiveShadow=true;}});environments[court].add(p);}})()
  ]);
  const failed=results.filter(r=>r.status==='rejected');for(const r of failed)console.warn('Court detail fallback:',r.reason);
  importedClub.state='ready';clubAssetLabel.textContent=failed.length?'Athlete ready · some court details unavailable':'Athlete + detailed court ready · CC0 assets';loadClubEnvironment(setup.court);
 }catch(e){importedClub.state='fallback';importedClub.error=e.message;clubAssetLabel.textContent='Using original artwork · reload to retry details';console.warn('Asset fallback:',e);}
}
// Start after the first interactive frame. Each asset is fetched locally and only once.
setTimeout(loadImportedClub,250);
