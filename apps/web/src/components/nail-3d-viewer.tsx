"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { ProductCategory } from "@/features/catalogue/products";
import { NAIL_POSITIONS, type NailCustomization, type NailShape } from "@/features/catalogue/nail-customization";
import styles from "./virtual-store.module.css";

type Nail3DViewerProps = {
  productId: string;
  productName: string;
  category: ProductCategory;
  image: string;
  model3d?: string;
  customization?: NailCustomization;
};

type PreviewMode = "loading" | "loaded" | "error" | "unavailable" | "illustrative";

type Palette = {
  base: string;
  accent: string;
  metalness: number;
  roughness: number;
};

const palettes: Record<string, Palette> = {
  "rose-french": { base: "#e8aeb5", accent: "#fff0e9", metalness: 0.08, roughness: 0.2 },
  "velvet-wine": { base: "#641c37", accent: "#d9a0ad", metalness: 0.16, roughness: 0.18 },
  "pearl-glaze": { base: "#e9dcd0", accent: "#fffaf2", metalness: 0.28, roughness: 0.14 },
  "bridal-glow": { base: "#d9a7a0", accent: "#f5d8bb", metalness: 0.32, roughness: 0.16 },
  "cherry-chrome": { base: "#a51f43", accent: "#f1a7b4", metalness: 0.62, roughness: 0.16 },
  "soft-nude": { base: "#c99d8d", accent: "#f2d9cb", metalness: 0.05, roughness: 0.24 },
  "golden-hour": { base: "#c49a55", accent: "#f7e3a9", metalness: 0.68, roughness: 0.18 },
  "midnight-gloss": { base: "#30223f", accent: "#a78ab9", metalness: 0.2, roughness: 0.16 },
};

function createNailGeometry(nailShape: NailShape) {
  const shape = new THREE.Shape();

  if (nailShape === "coffin") {
    shape.moveTo(-0.17, -0.55);
    shape.quadraticCurveTo(-0.2, -0.57, -0.2, -0.48);
    shape.lineTo(-0.17, 0.34);
    shape.lineTo(-0.27, 0.61);
    shape.quadraticCurveTo(-0.28, 0.67, -0.21, 0.68);
    shape.lineTo(0.21, 0.68);
    shape.quadraticCurveTo(0.28, 0.67, 0.27, 0.61);
    shape.lineTo(0.17, 0.34);
    shape.lineTo(0.2, -0.48);
    shape.quadraticCurveTo(0.2, -0.57, 0.17, -0.55);
    shape.quadraticCurveTo(0, -0.61, -0.17, -0.55);
  } else if (nailShape === "square") {
    shape.moveTo(-0.2, -0.55);
    shape.quadraticCurveTo(-0.23, -0.58, -0.23, -0.48);
    shape.lineTo(-0.23, 0.57);
    shape.quadraticCurveTo(-0.23, 0.68, -0.12, 0.69);
    shape.lineTo(0.12, 0.69);
    shape.quadraticCurveTo(0.23, 0.68, 0.23, 0.57);
    shape.lineTo(0.23, -0.48);
    shape.quadraticCurveTo(0.23, -0.58, 0.2, -0.55);
    shape.quadraticCurveTo(0, -0.61, -0.2, -0.55);
  } else {
    shape.moveTo(-0.16, -0.52);
    shape.quadraticCurveTo(-0.2, -0.58, -0.2, -0.43);
    shape.lineTo(-0.19, 0.32);
    shape.quadraticCurveTo(-0.15, 0.57, 0, 0.69);
    shape.quadraticCurveTo(0.15, 0.57, 0.19, 0.32);
    shape.lineTo(0.2, -0.43);
    shape.quadraticCurveTo(0.2, -0.58, 0.16, -0.52);
    shape.quadraticCurveTo(0, -0.61, -0.16, -0.52);
  }

  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.065,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.025,
    curveSegments: 12,
  });
}

function addFineLine(
  parent: THREE.Group,
  points: THREE.Vector3[],
  material: THREE.Material,
  radius = 0.008
) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, 18, radius, 6, false);
  parent.add(new THREE.Mesh(geometry, material));
}

function addFrenchTip(parent: THREE.Group, material: THREE.Material) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.245, 0.39);
  shape.quadraticCurveTo(0, 0.34, 0.245, 0.39);
  shape.lineTo(0.235, 0.52);
  shape.quadraticCurveTo(0, 0.67, -0.235, 0.52);
  shape.closePath();
  const tip = new THREE.Mesh(new THREE.ShapeGeometry(shape, 16), material);
  tip.position.z = 0.094;
  parent.add(tip);
}

function disposeObject3D(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
    meshMaterials.forEach((material) => materials.add(material));
  });

  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => {
    Object.values(material).forEach((value) => {
      if (value instanceof THREE.Texture) value.dispose();
    });
    material.dispose();
  });
}

export function Nail3DViewer({
  productId,
  productName,
  category,
  image,
  model3d,
  customization,
}: Nail3DViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const renderRef = useRef<(() => void) | null>(null);
  const [exportMessage, setExportMessage] = useState("");
  const [modelState, setModelState] = useState<{
    modelKey: string | undefined;
    mode: PreviewMode;
  }>(() => ({
    modelKey: model3d,
    mode: model3d && !customization ? "loading" : "illustrative",
  }));
  const previewMode: PreviewMode = customization
    ? "illustrative"
    : modelState.modelKey === model3d
      ? modelState.mode
      : model3d
        ? "loading"
        : "illustrative";
  const previewStatusByMode: Record<PreviewMode, string> = {
    loading: "Loading product model",
    loaded: "Product model loaded",
    error: "Model unavailable · Illustrative preview",
    unavailable: "3D unavailable · Product photo shown",
    illustrative: "Illustrative 3D preview",
  };
  const previewStatus = previewStatusByMode[previewMode];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
    } catch {
      setModelState({ modelKey: model3d, mode: "unavailable" });
      canvas.dataset.webgl = "unavailable";
      if (canvas.parentElement) canvas.parentElement.dataset.webgl = "unavailable";
      canvas.style.display = "none";
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0.05, 4.35);
    cameraRef.current = camera;

    scene.add(new THREE.HemisphereLight(0xfff4ed, 0x795b62, 2.1));

    const keyLight = new THREE.DirectionalLight(0xffffff, 3.1);
    keyLight.position.set(-3, 4, 5);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xf2c6c7, 1.7);
    fillLight.position.set(4, 1, 3);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(0xffe4c8, 24, 12);
    rimLight.position.set(0, 2.2, -1.5);
    scene.add(rimLight);

    const group = new THREE.Group();
    const proceduralGroup = new THREE.Group();
    group.add(proceduralGroup);
    groupRef.current = group;
    scene.add(group);

    let disposed = false;
    if (model3d && !customization) {
      const loader = new GLTFLoader();
      loader.load(
        model3d,
        (gltf) => {
          if (disposed) {
            disposeObject3D(gltf.scene);
            return;
          }
          const bounds = new THREE.Box3().setFromObject(gltf.scene);
          const center = bounds.getCenter(new THREE.Vector3());
          const size = bounds.getSize(new THREE.Vector3());
          const maxDimension = Math.max(size.x, size.y, size.z) || 1;
          gltf.scene.position.sub(center);
          gltf.scene.scale.setScalar(1.65 / maxDimension);
          gltf.scene.traverse((object) => {
            if (object instanceof THREE.Mesh) {
              object.castShadow = true;
              object.receiveShadow = true;
            }
          });
          proceduralGroup.visible = false;
          group.add(gltf.scene);
          setModelState({ modelKey: model3d, mode: "loaded" });
          renderRef.current?.();
        },
        undefined,
        () => {
          // Keep the procedural preview visible if an optional model is unavailable.
          if (!disposed) setModelState({ modelKey: model3d, mode: "error" });
        }
      );
    }

    const finishSettings = {
      gloss: { metalness: 0.08, roughness: 0.12 },
      matte: { metalness: 0.02, roughness: 0.72 },
      chrome: { metalness: 0.9, roughness: 0.16 },
      pearl: { metalness: 0.42, roughness: 0.2 },
    } as const;
    const defaultPalette = palettes[productId] ?? {
      base: category === "bridal" ? "#d6a98e" : category === "glam" ? "#79364e" : "#d9b4aa",
      accent: "#f8e4d8",
      metalness: 0.18,
      roughness: 0.2,
    };
    const selectedFinish = customization ? finishSettings[customization.finish] : null;
    const palette = customization
      ? {
          base: customization.color,
          accent: "#fff0e6",
          metalness: selectedFinish?.metalness ?? 0.08,
          roughness: selectedFinish?.roughness ?? 0.12,
        }
      : defaultPalette;

    const nailGeometry = createNailGeometry(customization?.shape ?? "square");
    const finishClearcoat = customization?.finish === "matte"
      ? 0.02
      : customization?.finish === "chrome"
        ? 0.85
        : 1;
    const finishClearcoatRoughness = customization?.finish === "matte"
      ? 0.68
      : customization?.finish === "pearl"
        ? 0.2
        : customization?.finish === "chrome"
          ? 0.12
          : 0.08;
    const nailMaterial = new THREE.MeshPhysicalMaterial({
      color: palette.base,
      metalness: palette.metalness,
      roughness: palette.roughness,
      clearcoat: finishClearcoat,
      clearcoatRoughness: finishClearcoatRoughness,
      reflectivity: customization?.finish === "chrome" ? 1 : 0.9,
    });
    const accentMaterial = new THREE.MeshPhysicalMaterial({
      color: palette.accent,
      metalness: customization ? palette.metalness : 0.24,
      roughness: customization ? Math.max(0.12, palette.roughness - 0.02) : 0.18,
      clearcoat: 1,
    });
    const goldMaterial = new THREE.MeshStandardMaterial({
      color: "#d6ad72",
      metalness: 0.82,
      roughness: 0.2,
    });
    const silverMaterial = new THREE.MeshStandardMaterial({
      color: "#e9e4e7",
      metalness: 0.9,
      roughness: 0.16,
    });
    const pearlMaterial = new THREE.MeshPhysicalMaterial({
      color: "#fff4e8",
      metalness: 0.18,
      roughness: 0.1,
      clearcoat: 1,
    });

    const offsets = [-0.92, -0.49, 0, 0.49, 0.92];
    const rotations = [-0.34, -0.17, 0, 0.17, 0.34];

    offsets.forEach((offset, index) => {
      const nailPosition = NAIL_POSITIONS[index] ?? NAIL_POSITIONS[0];
      const nailEdit = customization?.nailEdits?.[nailPosition.value];
      const nailDecoration = nailEdit?.decoration ?? customization?.decoration;
      const nailGroup = new THREE.Group();
      nailGroup.position.set(offset, Math.abs(offset) * -0.16, index === 2 ? 0.12 : 0);
      nailGroup.rotation.z = rotations[index];
      const scale = index === 0 || index === 4 ? 0.78 : index === 1 || index === 3 ? 0.91 : 1;
      nailGroup.scale.set(scale, index === 0 || index === 4 ? 0.88 : 1, 1);
      proceduralGroup.add(nailGroup);

      const fingerMaterial = nailMaterial.clone();
      fingerMaterial.color.set(nailEdit?.color ?? palette.base);
      const nail = new THREE.Mesh(nailGeometry, fingerMaterial);
      nail.castShadow = true;
      nail.receiveShadow = true;
      nailGroup.add(nail);

      if (!customization && (productId === "rose-french" || productId === "bridal-glow")) {
        addFrenchTip(nailGroup, accentMaterial);
        if (productId === "bridal-glow") {
          addFineLine(nailGroup, [
            new THREE.Vector3(-0.18, 0.28, 0.11),
            new THREE.Vector3(0, 0.24, 0.115),
            new THREE.Vector3(0.18, 0.28, 0.11),
          ], goldMaterial, 0.006);
        }
      }

      if (!customization && productId === "velvet-wine") {
        addFineLine(nailGroup, [
          new THREE.Vector3(0, -0.32, 0.105),
          new THREE.Vector3(0.015, 0.02, 0.105),
          new THREE.Vector3(0, 0.34, 0.105),
        ], goldMaterial, 0.009);
        if (index % 2 === 0) {
          const dot = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), goldMaterial);
          dot.position.set(0.09, 0.12, 0.12);
          nailGroup.add(dot);
        }
      }

      if (!customization && productId === "pearl-glaze") {
        const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), pearlMaterial);
        pearl.position.set(0, 0.1, 0.13);
        pearl.scale.set(1, 0.85, 0.48);
        nailGroup.add(pearl);
      }

      if (!customization && productId === "cherry-chrome") {
        [-0.12, 0.02, 0.16].forEach((y) => {
          addFineLine(nailGroup, [
            new THREE.Vector3(-0.19, y - 0.06, 0.11),
            new THREE.Vector3(0, y, 0.115),
            new THREE.Vector3(0.19, y + 0.06, 0.11),
          ], silverMaterial, 0.012);
        });
      }

      if (!customization && productId === "soft-nude") {
        addFineLine(nailGroup, [
          new THREE.Vector3(-0.17, -0.22, 0.11),
          new THREE.Vector3(-0.12, 0.08, 0.11),
          new THREE.Vector3(-0.04, 0.32, 0.11),
        ], goldMaterial, 0.006);
      }

      if (!customization && productId === "golden-hour") {
        [-0.13, 0.02, 0.14].forEach((x, fleckIndex) => {
          const fleck = new THREE.Mesh(
            new THREE.SphereGeometry(fleckIndex === 1 ? 0.035 : 0.022, 10, 8),
            goldMaterial
          );
          fleck.position.set(x, fleckIndex === 1 ? 0.18 : -0.04 + fleckIndex * 0.16, 0.12);
          fleck.scale.set(1.1, 0.65, 0.35);
          nailGroup.add(fleck);
        });
      }

      if (!customization && productId === "midnight-gloss") {
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), silverMaterial);
        star.position.set(index % 2 === 0 ? -0.08 : 0.09, 0.16, 0.13);
        nailGroup.add(star);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), pearlMaterial);
        dot.position.set(0.1, -0.12, 0.12);
        nailGroup.add(dot);
      }

      if (!customization && productId === "bridal-glow" && index === 2) {
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.105, 0),
          new THREE.MeshPhysicalMaterial({
            color: "#fff0e0",
            metalness: 0.35,
            roughness: 0.08,
            transmission: 0.12,
            clearcoat: 1,
          })
        );
        gem.position.set(0, 0.08, 0.19);
        gem.rotation.y = Math.PI / 4;
        nailGroup.add(gem);
      }

      if (customization && nailDecoration === "gold-lines") {
        addFineLine(
          nailGroup,
          [
            new THREE.Vector3(-0.12, -0.22, 0.12),
            new THREE.Vector3(0, 0.02, 0.125),
            new THREE.Vector3(0.12, 0.3, 0.12),
          ],
          goldMaterial,
          0.009
        );
      }

      if (customization && nailDecoration === "pearls") {
        const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), pearlMaterial);
        pearl.position.set(0, 0.08, 0.13);
        pearl.scale.set(1, 0.85, 0.48);
        nailGroup.add(pearl);
      }
    });

    if (!customization && productId === "pearl-glaze") {
      const centerPearl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), pearlMaterial);
      centerPearl.position.set(0, 0.02, 0.31);
      centerPearl.scale.set(1, 1, 0.55);
      proceduralGroup.add(centerPearl);
    }

    const render = () => renderer.render(scene, camera);
    renderRef.current = render;
    const resize = () => {
      const width = Math.max(canvas.clientWidth, 1);
      const height = Math.max(canvas.clientHeight, 1);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      render();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    let dragging = false;
    let previousX = 0;
    let previousY = 0;

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      dragging = true;
      previousX = event.clientX;
      previousY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      group.rotation.y += (event.clientX - previousX) * 0.009;
      group.rotation.x = THREE.MathUtils.clamp(
        group.rotation.x + (event.clientY - previousY) * 0.006,
        -0.45,
        0.45
      );
      previousX = event.clientX;
      previousY = event.clientY;
      render();
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const rotationStep = 0.12;
      if (event.key === "ArrowLeft") group.rotation.y -= rotationStep;
      else if (event.key === "ArrowRight") group.rotation.y += rotationStep;
      else if (event.key === "ArrowUp") {
        group.rotation.x = THREE.MathUtils.clamp(group.rotation.x - rotationStep, -0.45, 0.45);
      } else if (event.key === "ArrowDown") {
        group.rotation.x = THREE.MathUtils.clamp(group.rotation.x + rotationStep, -0.45, 0.45);
      } else if (event.key === "+" || event.key === "=") {
        camera.position.z = THREE.MathUtils.clamp(camera.position.z - 0.35, 3.2, 5.8);
      } else if (event.key === "-" || event.key === "_") {
        camera.position.z = THREE.MathUtils.clamp(camera.position.z + 0.35, 3.2, 5.8);
      } else if (event.key === "Home") {
        group.rotation.set(0, 0, 0);
        camera.position.set(0, 0.05, 4.35);
      } else {
        return;
      }
      event.preventDefault();
      render();
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      camera.position.z = THREE.MathUtils.clamp(
        camera.position.z + event.deltaY * 0.003,
        3.2,
        5.8
      );
      render();
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("keydown", onKeyDown);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      disposed = true;
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("keydown", onKeyDown);
      canvas.removeEventListener("wheel", onWheel);
      disposeObject3D(scene);
      nailMaterial.dispose();
      renderer.dispose();
      renderRef.current = null;
      groupRef.current = null;
      cameraRef.current = null;
    };
  }, [productId, category, model3d, customization]);

  function zoomBy(amount: number) {
    const camera = cameraRef.current;
    if (!camera) return;
    camera.position.z = THREE.MathUtils.clamp(camera.position.z + amount, 3.2, 5.8);
    renderRef.current?.();
  }

  function resetView() {
    groupRef.current?.rotation.set(0, 0, 0);
    if (cameraRef.current) cameraRef.current.position.set(0, 0.05, 4.35);
    renderRef.current?.();
  }

  function exportPreview() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      renderRef.current?.();
      canvas.toBlob((blob) => {
        if (!blob) {
          setExportMessage("Preview export is unavailable in this browser.");
          return;
        }
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "beautify-by-mansi-" + productId + "-preview.png";
        anchor.click();
        URL.revokeObjectURL(url);
        setExportMessage("3D preview image exported.");
      }, "image/png");
    } catch {
      setExportMessage("Preview could not be exported. Try again after the 3D view loads.");
    }
  }

  return (
    <div className={styles.nailViewer}>
      <Image
        src={image}
        alt={productName + " product reference"}
        fill
        sizes="(max-width: 760px) 100vw, 340px"
        className={styles.viewerFallback}
      />
      <canvas
        ref={canvasRef}
        className={styles.nailCanvas}
        tabIndex={0}
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown + - Home"
        aria-label={customization
          ? "Interactive custom design concept preview for " + productName + " press-on nails. Drag to rotate and use zoom controls."
          : "Interactive 3D preview of " + productName + " press-on nails. Drag to rotate and use zoom controls."}
      />
      <div className={styles.viewerTopline}>
        <span aria-live="polite">{customization ? "Custom design concept preview" : previewStatus}</span>
        <div className={styles.viewerControls}>
          <button type="button" onClick={() => zoomBy(-0.35)} aria-label="Zoom in">+</button>
          <button type="button" onClick={() => zoomBy(0.35)} aria-label="Zoom out">−</button>
          <button type="button" onClick={resetView}>Reset</button>
          <button type="button" onClick={exportPreview}>Export PNG</button>
        </div>
      </div>
      <p className={styles.viewerHint}>Drag to rotate · Use + / − to zoom · Focus the preview and use arrow keys to rotate; Home resets</p>
      {exportMessage && <span className={styles.exportMessage} role="status">{exportMessage}</span>}
      <span className={styles.viewerDisclaimer}>
        {customization
          ? "Custom design concept · Not a confirmed catalogue option"
          : previewMode === "loaded"
            ? "Product-specific 3D model · Handmade finish may vary"
            : previewMode === "unavailable"
              ? "Product photo shown · 3D rendering unavailable"
              : "Illustrative 3D sample · Actual nail art may vary"}
      </span>
    </div>
  );
}
