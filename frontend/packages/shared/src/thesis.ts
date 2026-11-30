/**
 * Single source of truth for everything in the interface that must agree with
 * the BI-EDE research protocol (v2.1). Edit THIS file — not individual pages —
 * when the pathologist-approved class mapping, deployment input specification
 * or frozen model bundle changes.
 *
 * Nothing in this file is a research result. Evaluation numbers must only be
 * added from frozen Stage 5 outputs (see MODEL_CARD.evaluation).
 */

export type ClassId = "healthy" | "fungal" | "mosaic_virus";

export type ClassInfo = {
  id: ClassId;
  /** Index in the canonical model output order (protocol: Healthy 0, Fungal 1, Mosaic Virus 2). */
  index: number;
  label: string;
  tone: "good" | "warn" | "bad";
  summary: string;
  visibleSigns: string[];
  generalCare: string[];
  studyNote: string;
};

/** Canonical class order. Must equal the model bundle's classOrder and the Worker's CLASS_ORDER. */
export const CLASS_ORDER: ClassId[] = ["healthy", "fungal", "mosaic_virus"];

export const CLASSES: Record<ClassId, ClassInfo> = {
  healthy: {
    id: "healthy",
    index: 0,
    label: "Healthy",
    tone: "good",
    summary: "No visible symptoms of the study's disease classes on the photographed leaf.",
    visibleSigns: [
      "Even green colour without spots, mottling or patches",
      "Normal leaf shape without unusual puckering or distortion"
    ],
    generalCare: [
      "Continue routine monitoring — early symptoms can be small",
      "Keep balanced irrigation and nutrition; remove crop debris",
      "Check other leaves and the underside of leaves as well"
    ],
    studyNote: "Matches the source dataset's \"Healthy Leaf\" class."
  },
  fungal: {
    id: "fungal",
    index: 1,
    label: "Fungal leaf disease",
    tone: "bad",
    summary: "Leaf-spot type symptoms of the fungal diseases included in the study's class definition.",
    visibleSigns: [
      "Brown, dark or tan spots, sometimes with rings or a yellow halo",
      "Spots may join into larger dead patches as the disease progresses"
    ],
    generalCare: [
      "Remove badly affected leaves and keep the field clean",
      "Avoid wetting leaves late in the day; improve air flow between plants",
      "Ask your local agriculture extension officer (e.g. DAE) before using any fungicide"
    ],
    studyNote: "In the study, the source \"Leaf Spot\" class is mapped to Fungal only after the pathologist confirms fungal etiology and compatible field subtypes (protocol §2.3). A spot alone does not prove a fungal cause."
  },
  mosaic_virus: {
    id: "mosaic_virus",
    index: 2,
    label: "Mosaic Virus",
    tone: "bad",
    summary: "Mosaic-type viral symptoms: irregular light and dark green patterns on the leaf.",
    visibleSigns: [
      "Light/dark green or yellow mottled (mosaic) pattern",
      "Leaves may be wrinkled, curled, smaller or distorted"
    ],
    generalCare: [
      "Viral infections cannot be cured with sprays — limit spread instead",
      "Remove clearly infected plants and control insect vectors",
      "Use healthy seedlings and keep weeds down; confirm with an expert"
    ],
    studyNote: "Matches the source dataset's \"Mosaic Virus Disease\" class, subject to the pathologist confirming a compatible definition for field images."
  }
};

/**
 * The model is a closed-set 3-class classifier: it ALWAYS returns one of the
 * classes above, even for images it was never designed for.
 */
export const OUT_OF_SCOPE = [
  { name: "White Mold", note: "Excluded from the study (protocol §2.2)." },
  { name: "Wilt", note: "Excluded from the study." },
  { name: "Insect pest damage", note: "Excluded from the study." },
  { name: "Mixed / co-infections", note: "Not modelled as a separate class." },
  { name: "Other crops, fruits, stems or non-leaf photos", note: "The model will still output one of the three classes — the result is meaningless." }
];

export const ENSEMBLE_MEMBERS = [
  { id: "mobilenet_v3_small", label: "MobileNetV3-Small", role: "Lightweight CNN" },
  { id: "efficientnet_b0", label: "EfficientNet-B0", role: "Efficient CNN" },
  { id: "convnext_tiny", label: "ConvNeXt-Tiny", role: "Modern CNN" }
] as const;

export const FUSION_LABELS: Record<string, string> = {
  uniform_soft_voting: "Uniform soft voting (primary)",
  weighted_soft_voting: "Weighted soft voting (secondary)"
};

/**
 * How users should photograph a leaf. Protocol S1.08/S2.01: the deployment
 * input specification comes from the field collection protocol, not from
 * observed target pixels. Replace these lines with the finalized
 * `deployment_input_spec.md` once Stage 1 locks it.
 */
export const DEPLOYMENT_INPUT_SPEC = {
  status: "draft" as "draft" | "locked",
  tips: [
    { title: "One intended leaf", text: "Photograph a single eggplant leaf. Keep the whole leaf inside the frame." },
    { title: "Field background is fine", text: "The model is designed for natural field backgrounds — you do not need a white sheet." },
    { title: "Daylight, sharp focus", text: "Avoid strong glare, deep shadow and motion blur. Hold the phone steady." },
    { title: "Original photo", text: "Upload the camera photo as taken — no filters, stickers, heavy cropping or editing." }
  ]
};

/**
 * Display-only advisory rules. These are interface heuristics, NOT calibrated
 * thresholds and NOT part of the thesis evaluation. Do not tune them on the
 * locked field test set.
 */
function readThreshold(raw: string | undefined, fallback: number) {
  const value = Number(raw);
  return raw && Number.isFinite(value) && value > 0 && value < 1 ? value : fallback;
}
export const REVIEW_RULES = {
  lowTopProbability: readThreshold(import.meta.env.VITE_REVIEW_MIN_PROBABILITY, 0.6),
  flagMemberDisagreement: true
};

/** Static model-card text. Live bundle details come from /api/model. */
export const MODEL_CARD = {
  projectName: "BI-EDE",
  title: "Background-robust ensemble deep learning for eggplant leaf disease classification",
  task: "Three-class leaf image classification (not object detection)",
  trainingData: "Public white-background eggplant leaf images (source domain), split by plant/duplicate groups",
  externalEvaluation: "Self-collected, pathologist-labelled natural-background field images (locked until the Stage 4 freeze)",
  method: [
    "Disease-preserving background randomization of verified leaf masks",
    "Paired-view consistency (Jensen–Shannon) regularization",
    "Probability-level fusion of three independently trained backbones"
  ],
  /**
   * Leave null until Stage 5 frozen evaluation outputs exist. When adding,
   * copy numbers from `external_results.csv` / `statistical_results.csv` with their CIs.
   */
  evaluation: null as null | { cohort: string; macroF1: string; ci95: string; source: string }
};

// ---------------------------------------------------------------------------
// Localized view of the thesis content (English is canonical; Bangla in thesis.bn.ts)
// ---------------------------------------------------------------------------
import { CLASSES_BN, DEPLOYMENT_TIPS_BN, MODEL_CARD_BN, OUT_OF_SCOPE_BN } from "./thesis.bn";

export type Lang = "en" | "bn";

export function thesisText(lang: Lang) {
  if (lang === "bn") {
    const classes = Object.fromEntries(CLASS_ORDER.map(id => [id, { ...CLASSES[id], ...CLASSES_BN[id] }])) as Record<ClassId, ClassInfo>;
    return {
      classes,
      outOfScope: OUT_OF_SCOPE_BN,
      tips: DEPLOYMENT_TIPS_BN,
      modelCard: { ...MODEL_CARD, ...MODEL_CARD_BN }
    };
  }
  return { classes: CLASSES, outOfScope: OUT_OF_SCOPE, tips: DEPLOYMENT_INPUT_SPEC.tips, modelCard: MODEL_CARD };
}
