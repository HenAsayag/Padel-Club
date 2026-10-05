// Presentation adapter: the imported skin follows the existing authoritative contact rig.
// Locomotion clips animate the lower body; padel poses and wrist IK take priority near contact.
export function createAthlete(THREE, cloneSkeleton, template, clips, model) {
  const skin=cloneSkeleton(template);skin.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(skin),height=bounds.max.y-bounds.min.y;
  skin.rotation.y=Math.PI;skin.scale.setScalar(1.78/height/model.heightScale);skin.position.y=-model.groundOffset/model.heightScale-bounds.min.y*skin.scale.x;
  model.root.add(skin);skin.updateWorldMatrix(true,true);
  const bones={},rest={},corrections={},rootQ=model.root.getWorldQuaternion(new THREE.Quaternion()).invert(),down=new THREE.Vector3(0,-1,0);
  skin.traverse(o=>{if(o.isBone){bones[o.name]=o;rest[o.name]={position:o.position.clone(),quaternion:o.quaternion.clone(),scale:o.scale.clone()};}if(o.isSkinnedMesh){o.frustumCulled=false;o.castShadow=o.receiveShadow=true;o.material=o.material.clone();o.material.envMapIntensity=.45;if(o.material.name==='Club jersey')o.material.color.set(model.id%2?'#e55a3d':'#d9f557');if(o.material.name==='Court shorts')o.material.color.set(model.id%2?'#eee8d8':'#152923');}});
  for(const [name,bone]of Object.entries(bones)){
    const q=bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(rootQ);
    const child=/upperarm/.test(name)?bones[name.replace('upperarm','lowerarm')]:/lowerarm/.test(name)?bones[name.replace('lowerarm','hand')]:/thigh/.test(name)?bones[name.replace('thigh','calf')]:/calf/.test(name)?bones[name.replace('calf','foot')]:null;
    if(child){const v=child.getWorldPosition(new THREE.Vector3()).sub(bone.getWorldPosition(new THREE.Vector3())).applyQuaternion(rootQ).normalize();q.premultiply(new THREE.Quaternion().setFromUnitVectors(v,down));}
    corrections[name]=q;
  }
  const mixer=new THREE.AnimationMixer(skin),actions={};for(const clip of clips){for(const track of clip.tracks){const name=track.name.slice(0,track.name.lastIndexOf('.'));if(!skin.getObjectByName(name))throw Error('Unbound athlete track: '+track.name);}actions[clip.name]=mixer.clipAction(clip).play();}
  const state={THREE,skin,bones,rest,corrections,mixer,actions,phase:model.id*.21,runBlend:0,handError:0,model};model.clubAsset=skin;return state;
}
export function updateAthlete(state,p,dt,mode) {
  const {THREE,skin,bones,rest,corrections,mixer,actions,model}=state;if(!skin.visible)return;
  const speed=Math.hypot(p.vx,p.vz),forward=(-Math.sin(p.facing)*p.vx-Math.cos(p.facing)*p.vz)/Math.max(.01,speed),contact=model.clock-model.contactAt<.5||model.clock-(model.airSwingAt??-100)<.5;
  const amount=!contact&&mode==='rally'&&forward>.6&&p.locomotion!=='shuffle'?Math.min(1,speed/1.5)*.8:0;
  state.runBlend+=(amount-state.runBlend)*(1-Math.exp(-Math.min(dt,.05)*14));state.phase+=speed*dt/2.3;
  const weights=[Math.max(0,1-speed),Math.max(0,1-Math.abs(speed-1.5)/1.5),Math.max(0,1-Math.abs(speed-3.6)/2.3),Math.max(0,Math.min(1,(speed-3.5)/2.5))],sum=weights.reduce((a,b)=>a+b,0)||1;
  for(const [i,name]of ['Idle_Loop','Walk_Loop','Jog_Fwd_Loop','Sprint_Loop'].entries()){const a=actions[name];a.setEffectiveWeight(weights[i]/sum);if(i)a.time=(state.phase%1)*a.getClip().duration;}
  for(const [name,bone]of Object.entries(bones)){bone.position.copy(rest[name].position);bone.scale.copy(rest[name].scale);}
  mixer.update(dt);skin.updateWorldMatrix(true,true);
  const v=new THREE.Vector3(),q=new THREE.Quaternion(),parentQ=new THREE.Quaternion();
  function orient(name,joint,weight=1){const bone=bones[name];joint.getWorldQuaternion(q).multiply(corrections[name]);bone.parent.getWorldQuaternion(parentQ).invert();q.premultiply(parentQ);bone.quaternion.slerp(q,weight);bone.updateWorldMatrix(false,true);}
  const pelvis=bones.pelvis,animatedY=pelvis.getWorldPosition(v).y;model.hips.getWorldPosition(v);v.y+=THREE.MathUtils.clamp(animatedY-v.y,-.035,.035)*state.runBlend;pelvis.parent.worldToLocal(v);pelvis.position.copy(v);
  orient('pelvis',model.hips);for(const name of ['spine_01','spine_02','spine_03'])orient(name,model.torso);orient('neck_01',model.neck);orient('Head',model.head);
  for(const [side,short]of [['left','l'],['right','r']]){const l=model.limbs[side];orient('thigh_'+short,l.thigh,1-state.runBlend);orient('calf_'+short,l.shin,1-state.runBlend);orient('foot_'+short,l.foot,1-state.runBlend);
    orient('upperarm_'+short,l.arm);orient('lowerarm_'+short,l.forearm);orient('hand_'+short,l.hand);
    fitWrist(THREE,state,short,l.hand.getWorldPosition(new THREE.Vector3()),l.forearm.getWorldPosition(new THREE.Vector3()));
    orient('hand_'+short,l.hand);
  }
  skin.updateWorldMatrix(true,true);
  state.handError=bones.hand_r.getWorldPosition(v).distanceTo(model.limbs.right.hand.getWorldPosition(new THREE.Vector3()));
}
export function fitWrist(THREE,state,side,target,hint){
  const {bones,rest}=state,upper=bones['upperarm_'+side],lower=bones['lowerarm_'+side],hand=bones['hand_'+side],start=upper.getWorldPosition(new THREE.Vector3()),scale=upper.getWorldScale(new THREE.Vector3()).x;
  const a=rest[lower.name].position.length()*scale,b=rest[hand.name].position.length()*scale,delta=target.clone().sub(start),distance=delta.length(),stretch=Math.max(1,Math.min(1.25,distance/(a+b)*1.005)),aa=a*stretch,bb=b*stretch,d=Math.max(.02,Math.min(distance,aa+bb-.0001));
  lower.position.copy(rest[lower.name].position).multiplyScalar(stretch);hand.position.copy(rest[hand.name].position).multiplyScalar(stretch);
  const direction=delta.normalize(),pole=hint.clone().sub(start);pole.addScaledVector(direction,-pole.dot(direction));if(pole.lengthSq()<.0001)pole.set(0,0,1).addScaledVector(direction,-direction.z);pole.normalize();
  const along=(aa*aa+d*d-bb*bb)/(2*d),bend=Math.sqrt(Math.max(0,aa*aa-along*along)),elbow=start.clone().addScaledVector(direction,along).addScaledVector(pole,bend);
  function aim(bone,child,point){bone.updateWorldMatrix(true,true);const from=bone.getWorldPosition(new THREE.Vector3()),current=child.getWorldPosition(new THREE.Vector3()).sub(from).normalize(),desired=point.clone().sub(from).normalize(),world=bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromUnitVectors(current,desired)),parent=bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();bone.quaternion.copy(parent.multiply(world));bone.updateWorldMatrix(false,true);}
  aim(upper,lower,elbow);aim(lower,hand,target);
}
