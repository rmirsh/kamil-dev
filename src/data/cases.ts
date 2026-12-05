interface LocalizedText {
  en: string;
  ru: string;
}

export interface ProjectCase {
  id: string;
  title: LocalizedText;
  summary: LocalizedText;
  task: LocalizedText;
  role: LocalizedText;
  architecture: LocalizedText;
  stack: string[];
  results: LocalizedText[];
  repositoryUrl?: string;
  demoUrl?: string;
  articleUrl?: string;
  order: number;
  published: boolean;
}

// Add only reviewed and confirmed case studies. Empty means no case section is rendered.
export const projectCases: ProjectCase[] = [];
