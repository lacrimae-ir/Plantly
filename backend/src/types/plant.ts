export interface SensorMetric {
  key: "suhu" | "kelembapan" | "oksigen";
  label: string;
  percentage: number;
  displayValue: string;
  idealRange: string;
  status: "optimal" | "perhatian";
}

export interface PlantQuote {
  id: string;
  quote: string;
  tip: string;
  category: string;
}

export interface PlantGuide {
  id: string;
  title: string;
  metric: string;
  summary: string;
  steps: string[];
}
