import * as THREE from "three";

/** Limpieza total: geometrías, materiales (con sus texturas y uniforms), sombras, entorno y contexto WebGL. */
export function disposeEcosystemScene(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  envRenderTarget: THREE.WebGLRenderTarget | null,
): void {
  const seen = new Set<THREE.Material>();
  const disposeTextureLike = (value: unknown) => {
    if (value instanceof THREE.Texture) value.dispose();
  };

  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      obj.geometry?.dispose();
      const mats: THREE.Material[] = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat || seen.has(mat)) continue;
        seen.add(mat);
        Object.values(mat).forEach(disposeTextureLike);
        if (mat instanceof THREE.ShaderMaterial) {
          Object.values(mat.uniforms).forEach((u) => disposeTextureLike(u.value));
        }
        mat.dispose();
      }
    }
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
    if (obj instanceof THREE.DirectionalLight) obj.shadow.map?.dispose();
  });

  scene.environment = null;
  envRenderTarget?.dispose();
  scene.clear();
  renderer.renderLists.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  renderer.domElement.parentNode?.removeChild(renderer.domElement);
}
