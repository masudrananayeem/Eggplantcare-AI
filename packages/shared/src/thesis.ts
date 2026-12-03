/**
 * Single source of truth for everything in the interface that must agree with
 * the BI-EDE thesis. Edit THIS file (and thesis.bn.ts for Bangla) — not individual
 * pages — when wording, the project details or the reported results change.
 *
 * Every number below is copied from the verified thesis results (Phase 0 verified
 * facts registry, Dec 2026). No number here was measured on photos uploaded to the app.
 * Which trained model the app actually uses is chosen in the admin console
 * (model registry), not in this file.
 */

export type ClassId = "healthy" | "fungal" | "mosaic_virus";

export type ClassInfo = {
  id: ClassId;
  /** Index in the canonical model output order (Healthy 0, Fungal 1, Mosaic Virus 2). */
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
    studyNote: "Source images come from the public dataset's \"Healthy Leaf\" class; field images were labelled from their visible appearance."
  },
  fungal: {
    id: "fungal",
    index: 1,
    label: "Fungal leaf disease",
    tone: "bad",
    summary: "Leaf-spot type symptoms of the fungal leaf diseases included in the study's class definition.",
    visibleSigns: [
      "Brown, dark or tan spots, sometimes with rings or a yellow halo",
      "Spots may join into larger dead patches as the disease progresses"
    ],
    generalCare: [
      "Remove badly affected leaves and keep the field clean",
      "Avoid wetting leaves late in the day; improve air flow between plants",
      "Ask your local agriculture extension officer (e.g. DAE) before using any fungicide"
    ],
    studyNote: "Labels are based on visible symptoms. No laboratory test confirmed a fungal cause, and a spot alone does not prove one."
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
    studyNote: "Field images in this class were relabelled after an agricultural expert's visual reassessment. No virus or laboratory test was done."
  }
};

/**
 * The model is a closed-set 3-class classifier: it ALWAYS returns one of the
 * classes above, even for images it was never designed for.
 */
export const OUT_OF_SCOPE = [
  { name: "White Mold", note: "Excluded from the study." },
  { name: "Wilt", note: "Excluded from the study." },
  { name: "Insect pest damage", note: "Excluded from the study." },
  { name: "Mixed / co-infections", note: "Not modelled as a separate class." },
  { name: "Other crops, fruits, stems or non-leaf photos", note: "The model will still output one of the three classes — the result is meaningless." }
];

/** Backbones trained in the thesis. Parameters and latency: thesis efficiency benchmark (Tesla T4, FP32, batch 1, seed 42, T3). */
export const ENSEMBLE_MEMBERS = [
  { id: "mobilenet_v3_small", label: "MobileNetV3-Small", role: "Lightweight CNN", paramsM: 1.52, latencyMs: 5.99 },
  { id: "efficientnet_b0", label: "EfficientNet-B0", role: "Efficient CNN", paramsM: 4.01, latencyMs: 13.28 },
  { id: "convnext_tiny", label: "ConvNeXt-Tiny", role: "Modern CNN", paramsM: 27.82, latencyMs: 13.88 }
] as const;
/** Whole uniform ensemble on the same benchmark. */
export const ENSEMBLE_BENCHMARK = { paramsM: 33.35, latencyMs: 25.67, hardware: "Tesla T4 GPU · FP32 · batch 1" };

export const FUSION_LABELS: Record<string, string> = {
  uniform_soft_voting: "Uniform soft voting",
  weighted_soft_voting: "Weighted soft voting",
  single_model: "Single backbone (no fusion)"
};

/** How users should photograph a leaf (follows the study's field image collection practice). */
export const DEPLOYMENT_INPUT_SPEC = {
  status: "locked" as "draft" | "locked",
  tips: [
    { title: "One intended leaf", text: "Photograph a single eggplant leaf. Keep the whole leaf inside the frame." },
    { title: "Field background is fine", text: "The study tests natural field backgrounds — you do not need a white sheet." },
    { title: "Daylight, sharp focus", text: "Avoid strong glare, deep shadow and motion blur. Hold the phone steady." },
    { title: "Original photo", text: "Upload the camera photo as taken — no filters, stickers, heavy cropping or editing." }
  ]
};

/**
 * Display-only advisory rules. These are interface heuristics, NOT calibrated
 * thresholds and NOT part of the thesis evaluation.
 */
function readThreshold(raw: string | undefined, fallback: number) {
  const value = Number(raw);
  return raw && Number.isFinite(value) && value > 0 && value < 1 ? value : fallback;
}
export const REVIEW_RULES = {
  lowTopProbability: readThreshold(import.meta.env.VITE_REVIEW_MIN_PROBABILITY, 0.6),
  flagMemberDisagreement: true
};

/** Project identity shown in the footer and on "About the model". */
export const PROJECT_INFO = {
  projectId: "SP26D01849",
  programme: "Final Year Design Project (FYDP)",
  department: "Department of Computer Science and Engineering",
  university: "Daffodil International University",
  year: "2026",
  team: [
    { name: "Masud Rana Nayeem", id: "0242310005101849", role: "Team leader" },
    { name: "Md Mahamudul Hasan Shuvo", id: "0242310005101830", role: "Member" }
  ],
  supervisor: { name: "Shah Md. Tanvir Siddiquee", title: "Assistant Professor" },
  coSupervisor: { name: "Mr. Md. Sadekur Rahman", title: "Assistant Professor" }
};

/** Static model-card text about the study. The live, active model comes from the registry (/api/model). */
export const MODEL_CARD = {
  projectName: "BI-EDE",
  title: "Investigating Background Sensitivity and Cross-Domain Generalization in Eggplant Disease Classification Using Deep Learning Ensembles",
  task: "Three-class leaf image classification (not object detection)",
  trainingData: "Public white-background eggplant leaf images (Howlader et al., Mendeley Data): 3,415 originals, 2,947 kept after quality and duplicate checks, split by 2,728 plant/duplicate groups — train 1,823 · selection 445 · fusion 236 · internal test 443.",
  externalEvaluation: "1,568 self-collected natural-background field images, kept locked until all models were frozen. Labels follow visible symptoms with an agricultural expert's reassessment; there was no laboratory confirmation.",
  method: [
    "Disease-preserving background randomization of verified leaf masks",
    "Paired-view Jensen–Shannon consistency regularization (regime T3, λ = 0.1)",
    "384 px letterbox input; three seeds (42, 123, 2026) per backbone",
    "Probability-level fusion of independently trained backbones (uniform or weighted soft voting)"
  ]
};

/** Verified thesis results on the external field test set (macro-F1 etc. in %). */
export const THESIS_RESULTS = {
  cohort: "External field test set · 1,568 images · Challenge checkpoint · mean of 3 seeds",
  rows: [
    { id: "t3_convnext", method: "T3 ConvNeXt-Tiny (single)", accuracy: 75.68, macroF1: 74.95, auc: 96.56 },
    { id: "t3_weighted", method: "T3 weighted ensemble", accuracy: 64.05, macroF1: 61.80, auc: 95.35 },
    { id: "t1_uniform", method: "T1 uniform ensemble (baseline)", accuracy: 53.17, macroF1: 46.80, auc: 81.94 },
    { id: "t3_uniform", method: "T3 uniform ensemble (primary)", accuracy: 51.02, macroF1: 45.46, auc: 92.85 },
    { id: "t2_uniform", method: "T2 uniform ensemble", accuracy: 43.18, macroF1: 33.50, auc: 90.05 }
  ],
  /** Differences in external macro-F1 (percentage points) with 95% CI (H2/H3 Bonferroni-adjusted). */
  hypotheses: [
    { id: "H1", comparison: "T3 − T1", delta: -1.34, ci: [-2.93, 0.24], supported: false },
    { id: "H2", comparison: "T2 − T1", delta: -13.30, ci: [-15.07, -11.49], supported: false },
    { id: "H3", comparison: "T3 − T2", delta: 11.96, ci: [10.88, 12.99], supported: true }
  ]
};

// ---------------------------------------------------------------------------
// Localized view of the thesis content (English is canonical; Bangla in thesis.bn.ts)
// ---------------------------------------------------------------------------
import { CLASSES_BN, DEPLOYMENT_TIPS_BN, MODEL_CARD_BN, OUT_OF_SCOPE_BN, RESULTS_BN } from "./thesis.bn";

export type Lang = "en" | "bn";

export function thesisText(lang: Lang) {
  if (lang === "bn") {
    const classes = Object.fromEntries(CLASS_ORDER.map(id => [id, { ...CLASSES[id], ...CLASSES_BN[id] }])) as Record<ClassId, ClassInfo>;
    return {
      classes,
      outOfScope: OUT_OF_SCOPE_BN,
      tips: DEPLOYMENT_TIPS_BN,
      modelCard: { ...MODEL_CARD, ...MODEL_CARD_BN },
      results: {
        ...THESIS_RESULTS,
        cohort: RESULTS_BN.cohort,
        rows: THESIS_RESULTS.rows.map(r => ({ ...r, method: RESULTS_BN.methods[r.id as keyof typeof RESULTS_BN.methods] || r.method }))
      }
    };
  }
  return { classes: CLASSES, outOfScope: OUT_OF_SCOPE, tips: DEPLOYMENT_INPUT_SPEC.tips, modelCard: MODEL_CARD, results: THESIS_RESULTS };
}
