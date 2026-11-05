export interface MockPaper {
  id: string;
  title: string;
  authors: { name: string; institution?: string }[];
  year: number;
  venue: string;
  doi: string;
  citationCount: number;
  referenceCount: number;
  similarCount: number;
  abstract: string;
  keywords: string[];
  pdfUrl?: string;
  paperUrl?: string;
  isOpenAccess?: boolean;
  isIncomplete?: boolean;
}

export const MOCK_PAPERS: MockPaper[] = [
  {
    id: "W2963403868",
    title: "Attention Is All You Need",
    authors: [
      { name: "Ashish Vaswani", institution: "Google Brain" },
      { name: "Noam Shazeer", institution: "Google Brain" },
      { name: "Niki Parmar", institution: "Google Research" },
      { name: "Jakob Uszkoreit", institution: "Google Research" },
      { name: "Llion Jones", institution: "Google Research" },
      { name: "Aidan N. Gomez", institution: "University of Toronto" },
      { name: "Łukasz Kaiser", institution: "Google Brain" },
      { name: "Illia Polosukhin", institution: "Google Research" },
    ],
    year: 2017,
    venue: "NeurIPS 2017",
    doi: "10.48550/arXiv.1706.03762",
    citationCount: 112450,
    referenceCount: 42,
    similarCount: 1420,
    isOpenAccess: true,
    abstract:
      "The dominant sequence transduction models are based on complex recurrent or convolutional neural networks that include an encoder and a decoder. We propose a new simple network architecture, the Transformer, based solely on attention mechanisms, dispensing with recurrence and convolutions entirely.",
    keywords: ["Transformer", "Self-Attention", "Deep Learning", "NLP", "Neural Machine Translation"],
  },
  {
    id: "W2100837269",
    title: "Deep Residual Learning for Image Recognition",
    authors: [
      { name: "Kaiming He", institution: "Microsoft Research" },
      { name: "Xiangyu Zhang", institution: "Microsoft Research" },
      { name: "Shaoqing Ren", institution: "Microsoft Research" },
      { name: "Jian Sun", institution: "Microsoft Research" },
    ],
    year: 2016,
    venue: "CVPR 2016 (Best Paper)",
    doi: "10.1109/CVPR.2016.90",
    citationCount: 184200,
    referenceCount: 41,
    similarCount: 2310,
    isOpenAccess: true,
    abstract:
      "Deeper neural networks are more difficult to train. We present a residual learning framework to ease the training of networks that are substantially deeper than those used previously. We explicitly reformulate the layers as learning residual functions with reference to the layer inputs.",
    keywords: ["ResNet", "Residual Connections", "Computer Vision", "Convolutional Networks"],
  },
  {
    id: "W2964177724",
    title: "BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding",
    authors: [
      { name: "Jacob Devlin", institution: "Google AI Language" },
      { name: "Ming-Wei Chang", institution: "Google AI Language" },
      { name: "Kenton Lee", institution: "Google AI Language" },
      { name: "Kristina Toutanova", institution: "Google AI Language" },
    ],
    year: 2018,
    venue: "NAACL 2019",
    doi: "10.18653/v1/N19-1423",
    citationCount: 89400,
    referenceCount: 45,
    similarCount: 980,
    isOpenAccess: true,
    abstract:
      "We introduce a new language representation model called BERT, which stands for Bidirectional Encoder Representations from Transformers. Unlike recent language representation models, BERT is designed to pre-train deep bidirectional representations from unlabeled text by jointly conditioning on both left and right context in all layers.",
    keywords: ["BERT", "Pre-training", "Language Models", "Bidirectional Encoder", "NLP"],
  },
  {
    id: "W3032549271",
    title: "Language Models are Few-Shot Learners (GPT-3)",
    authors: [
      { name: "Tom B. Brown", institution: "OpenAI" },
      { name: "Benjamin Mann", institution: "OpenAI" },
      { name: "Nick Ryder", institution: "OpenAI" },
      { name: "Melanie Subbiah", institution: "OpenAI" },
      { name: "Dario Amodei", institution: "OpenAI" },
    ],
    year: 2020,
    venue: "NeurIPS 2020",
    doi: "10.48550/arXiv.2005.14165",
    citationCount: 42100,
    referenceCount: 78,
    similarCount: 1120,
    isOpenAccess: true,
    abstract:
      "Recent work has demonstrated substantial gains on many NLP tasks and benchmarks by pre-training on a large corpus of text followed by fine-tuning on a specific task. Here we show that scaling up language models greatly improves task-agnostic, few-shot performance, sometimes even reaching competitiveness with prior state-of-the-art fine-tuning approaches.",
    keywords: ["GPT-3", "Few-Shot Learning", "Large Language Models", "Prompt Engineering"],
  },
  {
    id: "W3181822815",
    title: "Highly accurate protein structure prediction with AlphaFold",
    authors: [
      { name: "John Jumper", institution: "DeepMind" },
      { name: "Richard Evans", institution: "DeepMind" },
      { name: "Alexander Pritzel", institution: "DeepMind" },
      { name: "Demis Hassabis", institution: "DeepMind" },
    ],
    year: 2021,
    venue: "Nature 596, 583–589",
    doi: "10.1038/s41586-021-03819-2",
    citationCount: 24600,
    referenceCount: 60,
    similarCount: 840,
    isOpenAccess: true,
    abstract:
      "Proteins are essential to life, and understanding their structure can facilitate a mechanistic understanding of their function. We present AlphaFold, a computational method that predicts 3D structures with atomic accuracy, regularly producing models with accuracy competitive with experiment.",
    keywords: ["AlphaFold", "Protein Folding", "Structural Biology", "Deep Learning", "Bioinformatics"],
  },
  {
    id: "W2741809807",
    title: "Semi-Supervised Classification with Graph Convolutional Networks",
    authors: [
      { name: "Thomas N. Kipf", institution: "University of Amsterdam" },
      { name: "Max Welling", institution: "University of Amsterdam" },
    ],
    year: 2017,
    venue: "ICLR 2017",
    doi: "10.48550/arXiv.1609.02907",
    citationCount: 38900,
    referenceCount: 35,
    similarCount: 890,
    isOpenAccess: true,
    abstract:
      "We present a scalable approach for semi-supervised learning on graph-structured data that is based on an efficient variant of convolutional neural networks which operate directly on graphs. We motivate our convolutional architecture via a localized first-order approximation of spectral graph convolutions.",
    keywords: ["Graph Neural Networks", "GCN", "Graph Representation", "Semi-Supervised"],
  },
  {
    id: "W3105089608",
    title: "An Image is Worth 16x16 Words: Transformers for Image Recognition at Scale (ViT)",
    authors: [
      { name: "Alexey Dosovitskiy", institution: "Google Research" },
      { name: "Lucas Beyer", institution: "Google Research" },
      { name: "Alexander Kolesnikov", institution: "Google Research" },
      { name: "Neil Houlsby", institution: "Google Research" },
    ],
    year: 2021,
    venue: "ICLR 2021",
    doi: "10.48550/arXiv.2010.11929",
    citationCount: 34500,
    referenceCount: 52,
    similarCount: 760,
    isOpenAccess: true,
    abstract:
      "While the Transformer architecture has become the de-facto standard for natural language processing tasks, its applications to computer vision remain limited. In vision, attention is either applied in conjunction with convolutional networks, or used to replace certain components. We show that this reliance on CNNs is not necessary and a pure transformer applied directly to sequences of image patches can perform exceedingly well.",
    keywords: ["Vision Transformer", "ViT", "Computer Vision", "Self-Attention", "Image Classification"],
  },
  {
    id: "W3088710214",
    title: "Denoising Diffusion Probabilistic Models (DDPM)",
    authors: [
      { name: "Jonathan Ho", institution: "UC Berkeley" },
      { name: "Ajay Jain", institution: "UC Berkeley" },
      { name: "Pieter Abbeel", institution: "UC Berkeley" },
    ],
    year: 2020,
    venue: "NeurIPS 2020",
    doi: "10.48550/arXiv.2006.11239",
    citationCount: 16700,
    referenceCount: 46,
    similarCount: 650,
    isOpenAccess: true,
    abstract:
      "We present high quality image synthesis results using diffusion probabilistic models, a class of latent variable models inspired by considerations from nonequilibrium thermodynamics. Our best results are obtained by training on a weighted variational bound designed according to a novel connection between diffusion models and denoising score matching with Langevin dynamics.",
    keywords: ["Diffusion Models", "Generative AI", "Image Generation", "Score Matching", "Langevin"],
  },
  {
    id: "W2145321689",
    title: "Adam: A Method for Stochastic Optimization",
    authors: [
      { name: "Diederik P. Kingma", institution: "OpenAI" },
      { name: "Jimmy Ba", institution: "University of Toronto" },
    ],
    year: 2015,
    venue: "ICLR 2015",
    doi: "10.48550/arXiv.1412.6980",
    citationCount: 154000,
    referenceCount: 28,
    similarCount: 1890,
    isOpenAccess: true,
    abstract:
      "We introduce Adam, an algorithm for first-order gradient-based optimization of stochastic objective functions, based on adaptive estimates of lower-order moments. The method is straightforward to implement, is computationally efficient, has little memory requirements, is invariant to diagonal rescaling of the gradients, and is well suited for problems that are large in terms of data and/or parameters.",
    keywords: ["Optimization", "Gradient Descent", "Deep Learning", "Adam", "Machine Learning"],
  },
  {
    id: "W2087588358",
    title: "A programmable dual-RNA-guided DNA endonuclease in adaptive bacterial immunity (CRISPR-Cas9)",
    authors: [
      { name: "Martin Jinek", institution: "University of California, Berkeley" },
      { name: "Krzysztof Chylinski", institution: "University of Vienna" },
      { name: "Emmanuelle Charpentier", institution: "Umeå University" },
      { name: "Jennifer A. Doudna", institution: "University of California, Berkeley" },
    ],
    year: 2012,
    venue: "Science 337, 816–821",
    doi: "10.1126/science.1225829",
    citationCount: 32100,
    referenceCount: 38,
    similarCount: 1650,
    isOpenAccess: true,
    abstract:
      "Bacteria and archaea have evolved adaptive RNA-mediated defense systems called CRISPR/Cas. We demonstrate that Cas9 endonuclease can be programmed with single guide RNAs for targeted genome editing.",
    keywords: ["CRISPR", "Cas9", "Genome Editing", "Molecular Genetics", "RNA-guided"],
  },
  {
    id: "W2981944810",
    title: "Quantum supremacy using a programmable superconducting processor",
    authors: [
      { name: "Frank Arute", institution: "Google Quantum AI" },
      { name: "Kunal Arya", institution: "Google Quantum AI" },
      { name: "John M. Martinis", institution: "Google Quantum AI" },
    ],
    year: 2019,
    venue: "Nature 574, 505–510",
    doi: "10.1038/s41586-019-1666-5",
    citationCount: 6800,
    referenceCount: 48,
    similarCount: 420,
    isOpenAccess: true,
    abstract:
      "The promise of quantum computers is that certain computational tasks might be executed exponentially faster on a quantum processor than on a classical processor. We demonstrate quantum supremacy on a Sycamore chip.",
    keywords: ["Quantum Computing", "Superconducting Qubits", "Quantum Supremacy", "Sycamore"],
  },
  {
    id: "W2112856425",
    title: "Efficient Estimation of Word Representations in Vector Space (Word2Vec)",
    authors: [
      { name: "Tomas Mikolov", institution: "Google" },
      { name: "Kai Chen", institution: "Google" },
      { name: "Greg Corrado", institution: "Google" },
      { name: "Jeffrey Dean", institution: "Google" },
    ],
    year: 2013,
    venue: "ICLR 2013",
    doi: "10.48550/arXiv.1301.3781",
    citationCount: 46200,
    referenceCount: 32,
    similarCount: 890,
    isOpenAccess: true,
    abstract:
      "We propose two novel model architectures for computing continuous vector representations of words from very large datasets. The quality of these representations is measured in a word similarity task, and the results are compared to the previously best performing techniques based on different types of neural networks.",
    keywords: ["Word Embeddings", "Word2Vec", "NLP", "Continuous Bag-of-Words", "Skip-gram"],
  },
];

export const MOCK_CITATIONS_MAP: Record<string, string[]> = {
  // Paper ID -> Array of papers that cite it
  "W2963403868": ["W2964177724", "W3032549271", "W3105089608", "W3181822815"], // Attention cited by BERT, GPT-3, ViT, AlphaFold
  "W2100837269": ["W2963403868", "W3105089608", "W3088710214"], // ResNet cited by Transformer, ViT, DDPM
  "W2964177724": ["W3032549271"], // BERT cited by GPT-3
  "W2145321689": ["W2963403868", "W2100837269", "W2964177724", "W3032549271", "W3105089608", "W3088710214"], // Adam cited by all
  "W2112856425": ["W2963403868", "W2964177724"], // Word2Vec cited by Transformer & BERT
};

export const MOCK_REFERENCES_MAP: Record<string, string[]> = {
  // Paper ID -> Array of papers it references
  "W2963403868": ["W2100837269", "W2145321689", "W2112856425"], // Transformer references ResNet, Adam, Word2Vec
  "W2964177724": ["W2963403868", "W2145321689", "W2112856425"], // BERT references Transformer, Adam, Word2Vec
  "W3032549271": ["W2963403868", "W2964177724", "W2145321689"], // GPT-3 references Transformer, BERT, Adam
  "W3105089608": ["W2963403868", "W2100837269", "W2145321689"], // ViT references Transformer, ResNet, Adam
  "W3181822815": ["W2963403868", "W2145321689", "W2100837269"], // AlphaFold references Transformer, Adam, ResNet
  "W3088710214": ["W2100837269", "W2145321689"], // DDPM references ResNet, Adam
};

export const SEARCH_SUGGESTION_PILLS = [
  "Attention Is All You Need",
  "Graph Convolutional Networks",
  "Deep Residual Learning",
  "AlphaFold",
  "Vision Transformers",
  "Diffusion Models",
  "CRISPR-Cas9",
];

export function getPaperById(id: string): MockPaper | undefined {
  return MOCK_PAPERS.find((p) => p.id === id);
}

export function searchMockPapers(query: string): MockPaper[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  return MOCK_PAPERS.filter(
    (paper) =>
      paper.title.toLowerCase().includes(q) ||
      paper.doi.toLowerCase().includes(q) ||
      paper.keywords.some((k) => k.toLowerCase().includes(q)) ||
      paper.authors.some((a) => a.name.toLowerCase().includes(q))
  );
}

export function getReferencesForPaper(paperId: string): MockPaper[] {
  const refIds = MOCK_REFERENCES_MAP[paperId] || [];
  return refIds.map((id) => getPaperById(id)).filter(Boolean) as MockPaper[];
}

export function getCitationsForPaper(paperId: string): MockPaper[] {
  const citeIds = MOCK_CITATIONS_MAP[paperId] || [];
  return citeIds.map((id) => getPaperById(id)).filter(Boolean) as MockPaper[];
}

export function getSimilarPapers(paperId: string): MockPaper[] {
  const current = getPaperById(paperId);
  if (!current) return [];

  return MOCK_PAPERS.filter(
    (p) =>
      p.id !== paperId &&
      (p.keywords.some((k) => current.keywords.includes(k)) ||
        p.year === current.year ||
        Math.abs(p.year - current.year) <= 3)
  );
}
