export interface ParsedProblemSubtask {
  label: string;
  percent?: string;
  condition: string;
}

export interface ParsedProblemSample {
  input: string;
  output: string;
  explanation?: string;
}

/**
 * Canonical schema shared between backend DocumentProblemParser (PDF/DOCX)
 * and frontend ProblemStatementReader / ContestWizard / ProblemManager.
 */
export interface ParsedProblemPayload {
  code: string;
  title: string;
  timeLimitMs?: number;
  memoryLimitMb?: number;
  statementMarkdown: string;
  inputFormat?: string;
  outputFormat?: string;
  constraints?: string;
  subtasks?: ParsedProblemSubtask[];
  samples: ParsedProblemSample[];
  parseWarnings?: string[];
}
