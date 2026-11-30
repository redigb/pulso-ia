import * as THREE from "three";

/** Libera recursivamente geometrías, materiales, texturas, entorno, composer y renderer. */
export function disposeThreeScene(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  composer?: { dispose?: () => void } | null,
  envTarget?: THREE.WebGLRenderTarget | null,
): void {
  const seenMaterials = new Set<THREE.Material>();
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
      obj.geometry?.dispose();
      const materials: THREE.Material[] = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of materials) {
        if (!mat || seenMaterials.has(mat)) continue;
        seenMaterials.add(mat);
        for (const value of Object.values(mat)) {
          if (value && typeof value === "object" && "isTexture" in value && value.isTexture) {
            (value as THREE.Texture).dispose();
          }
        }
        if (mat instanceof THREE.ShaderMaterial) {
          for (const u of Object.values(mat.uniforms)) {
            if (u.value && typeof u.value === "object" && "isTexture" in u.value) {
              (u.value as THREE.Texture).dispose();
            }
          }
        }
        mat.dispose();
      }
    }
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
    if (obj instanceof THREE.Light && "shadow" in obj) {
      (obj as THREE.DirectionalLight).shadow?.map?.dispose();
    }
  });

  scene.environment = null;
  envTarget?.dispose();
  composer?.dispose?.();
  renderer.renderLists.dispose();
  renderer.dispose();
  if (renderer.domElement.parentNode) {
    renderer.domElement.parentNode.removeChild(renderer.domElement);
  }
}
