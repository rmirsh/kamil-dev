import type { CodeLine, CodeToken } from '../lib/code-panel';

export interface LocalizedText {
  en: string;
  ru: string;
}

export interface PanelDetail {
  label: LocalizedText;
  lines: LocalizedText[];
}

interface Technology {
  id: string;
  name: string;
  target: string;
}

interface StackGroup {
  id: 'ai' | 'backend' | 'infrastructure';
  label: LocalizedText;
  summary: LocalizedText;
  target: string;
  technologies: Technology[];
}

const technologies = (names: Record<string, string>): Technology[] =>
  Object.entries(names).map(([id, name]) => ({ id, name, target: `tech-${id}` }));

export const stackGroups: StackGroup[] = [
  {
    id: 'ai',
    target: 'stack-ai',
    label: { en: 'AI', ru: 'AI' },
    summary: {
      en: 'LLM applications, retrieval, agents and evaluation.',
      ru: 'LLM-приложения, поиск, агенты и оценка качества.',
    },
    technologies: technologies({
      openai: 'OpenAI API',
      langgraph: 'LangGraph',
      langchain: 'LangChain',
      mcp: 'MCP',
      rag: 'RAG',
      pgvector: 'pgvector',
      deepeval: 'DeepEval',
    }),
  },
  {
    id: 'backend',
    target: 'stack-backend',
    label: { en: 'Backend', ru: 'Backend' },
    summary: {
      en: 'Production Python services, data and asynchronous workflows.',
      ru: 'Production-сервисы на Python, данные и асинхронные задачи.',
    },
    technologies: technologies({
      python: 'Python',
      fastapi: 'FastAPI',
      django: 'Django',
      pydantic: 'Pydantic',
      sqlalchemy: 'SQLAlchemy',
      postgresql: 'PostgreSQL',
      kafka: 'Kafka',
      rabbitmq: 'RabbitMQ',
      redis: 'Redis',
      celery: 'Celery',
      airflow: 'Airflow',
    }),
  },
  {
    id: 'infrastructure',
    target: 'stack-infrastructure',
    label: { en: 'Infrastructure', ru: 'Инфраструктура' },
    summary: {
      en: 'Containers, delivery, tests and observability.',
      ru: 'Контейнеры, доставка, тесты и наблюдаемость.',
    },
    technologies: technologies({
      docker: 'Docker',
      kubernetes: 'Kubernetes',
      helm: 'Helm',
      pytest: 'pytest',
      opentelemetry: 'OpenTelemetry',
    }),
  },
];

const text = (value: string, syntax: CodeToken['syntax'] = 'text'): CodeToken => ({ text: value, syntax });
const line = (id: string, value: string, target?: string): CodeLine => ({
  id,
  target,
  tokens: [text(value, value.startsWith('//') ? 'comment' : 'text')],
});

export const homeCodeLines: CodeLine[] = [
  line('home-file', '// index.astro'),
  line('home-name', 'kamil ayupov'),
  line('home-role', 'ai engineer · production python'),
  line('home-specialization', 'llm apps · rag · agents · tools · evaluation'),
  line('home-space', ''),
  line('home-projects', '→ view projects', 'action-projects'),
  line('home-cv', '↓ download cv', 'action-cv'),
  line('home-email', '@ ayupovkamil@gmail.com', 'contact-email'),
  line('home-github', 'gh github.com/rmirsh', 'contact-github'),
  line('home-linkedin', 'in linkedin.com/in/kamil-ayupov-79261a289', 'contact-linkedin'),
  line('home-stack-space', ''),
  ...stackGroups.flatMap(group => [
    line(`${group.id}-category`, `// ${group.label.en}`, group.target),
    ...group.technologies.map(tech => line(`${group.id}-${tech.id}`, `  ${tech.name.toLowerCase()}`, tech.target)),
  ]),
];

const actionDetails: Record<string, PanelDetail> = {
  'action-projects': {
    label: { en: 'action.projects', ru: 'действие.проекты' },
    lines: [{ en: 'Browse public work and repositories.', ru: 'Открыть публичные работы и репозитории.' }],
  },
  'action-cv': {
    label: { en: 'action.cv', ru: 'действие.cv' },
    lines: [{ en: "Download Kamil's current CV.", ru: 'Скачать актуальное CV Kamil.' }],
  },
  'contact-email': {
    label: { en: 'contact.email', ru: 'контакт.email' },
    lines: [{ en: 'ayupovkamil@gmail.com', ru: 'ayupovkamil@gmail.com' }],
  },
  'contact-github': {
    label: { en: 'contact.github', ru: 'контакт.github' },
    lines: [{ en: 'github.com/rmirsh', ru: 'github.com/rmirsh' }],
  },
  'contact-linkedin': {
    label: { en: 'contact.linkedin', ru: 'контакт.linkedin' },
    lines: [{ en: 'Open Kamil’s LinkedIn profile.', ru: 'Открыть профиль Kamil в LinkedIn.' }],
  },
};

export const homePanelDetails: Record<string, PanelDetail> = {
  ...actionDetails,
  ...Object.fromEntries(stackGroups.flatMap(group => [
    [group.target, {
      label: { en: `stack.${group.id}`, ru: `стек.${group.id}` },
      lines: [group.summary],
    }],
    ...group.technologies.map(tech => [tech.target, {
      label: { en: `${tech.name} · ${group.label.en}`, ru: `${tech.name} · ${group.label.ru}` },
      lines: [group.summary],
    }]),
  ])),
};
