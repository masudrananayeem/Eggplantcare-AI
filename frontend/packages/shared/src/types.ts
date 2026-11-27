export type Prediction = {
  classId: string;
  disease: string;
  confidence: number;
};

export type ScanResult = {
  id: string;
  disease: string;
  classId: string;
  confidence: number;
  topPredictions: Prediction[];
  createdAt: string;
  imageUrl?: string;
  imagePath?: string;
  status: "completed";
};

export type ScanRecord = ScanResult & {
  userId: string;
};

export type DashboardStats = {
  totalScans: number;
  healthyScans: number;
  diseaseScans: number;
  recentScans: ScanRecord[];
};
