import { Contest } from '../../types';

export interface WizardImportedProblem {
  id?: string;
  code: string;
  title: string;
  description?: string;
  statement?: string;
  statementHtml?: string;
  inputDescription?: string;
  outputDescription?: string;
  constraints?: string;
  subtasks?: any[];
  points?: number;
  timeLimit?: number; // seconds
  memoryLimit?: number; // MB
  ioMode?: 'stdin' | 'freopen';
  inputFile?: string;
  outputFile?: string;
  samples?: { input: string; output: string; explanation?: string }[];
  testCases: { name: string; input: string; expectedOutput: string; points: number }[];
  testCount?: number;
  isExisting?: boolean;
  warnings?: string[];
  confidence?: number;
  sampleCode?: string;
  status: 'valid' | 'invalid';
  error?: string;
}

export interface ContestPreset {
  id: string;
  name: string;
  badge: string;
  description: string;
  isCustom?: boolean;
  config: Partial<Contest>;
}

export interface PreflightTestResult {
  success: boolean;
  status: string;
  score: number;
  passedTests: number;
  totalTests: number;
  executionTime: number;
  maxMemory?: number;
  compileError?: string | null;
  details?: any[];
}

export type WizardStepIndex = 1 | 2 | 3 | 4;

export interface ContestWizardFormState extends Partial<Contest> {
  allowExternalIde?: boolean;
}
