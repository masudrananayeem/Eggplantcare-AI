export type Prediction = {
  classId: string;
  disease: string;
  confidence: number;
};

export type MemberOutput = {
  name: string;
  probabilities: Record<string, number>;
};

export type ScanModelInfo = {
  bundleId: string;
  regime?: string;
  checkpointPolicy?: string;
  seed?: number;
  inputSize?: number;
  manifestSha256?: string;
  dummy?: boolean;
};

export type ScanResult = {
  id: string;
  disease: string;
  classId: string;
  confidence: number;
  topPredictions: Prediction[];
  /** Fused probability for every class (contract v2). Null for legacy records. */
  probabilities?: Record<string, number> | null;
  /** Per-backbone probabilities (contract v2). */
  members?: MemberOutput[];
  fusionMethod?: string | null;
  model?: ScanModelInfo | null;
  contractVersion?: string;
  inferenceMs?: number | null;
  createdAt: string;
  imagePath?: string;
  /** SHA-256 of the analyzed file — lets you prove app images never entered thesis datasets. */
  imageSha256?: string;
  status: "completed";
};

export type ScanRecord = ScanResult & {
  userId: string;
};

export type DashboardStats = {
  totalScans: number;
  classCounts: Record<string, number>;
  recentScans: ScanRecord[];
};

export type HealthStatus = {
  ok: boolean;
  service: string;
  aiConfigured: boolean;
  databaseConfigured: boolean;
  storageConfigured?: boolean;
  rateLimited?: boolean;
  classOrder?: string[];
  contractVersion?: string;
};

export type LiveModelInfo = {
  configured: boolean;
  reachable?: boolean;
  info?: {
    bundleId?: string;
    dummy?: boolean;
    regime?: string;
    checkpointPolicy?: string;
    seed?: number;
    classOrder?: string[];
    fusionMethod?: string;
    inputSize?: number;
    resizeMode?: string;
    manifestSha256?: string;
    freezeRecordSha256?: string;
    members?: { name?: string; sha256?: string }[];
  };
};

export type ExplanationCell = { x: number; y: number; w: number; h: number; drop: number };

/** Occlusion map in original-image fractions (0–1). Qualitative only; never stored. */
export type Explanation = {
  method: "occlusion";
  grid: number;
  targetClass: string;
  baseProbability: number | null;
  cells: ExplanationCell[];
  dummy: boolean;
  timingMs: number | null;
};
