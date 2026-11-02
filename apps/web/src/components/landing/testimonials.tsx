import { Quote } from "lucide-react";

interface TestimonialItem {
  name: string;
  role: string;
  institution: string;
  quote: string;
  tag: string;
}

const TESTIMONIALS: TestimonialItem[] = [
  {
    name: "Dr. Sezen Arslan",
    role: "Associate Professor of Applied Linguistics",
    institution: "Van Yüzüncü Yıl University",
    quote:
      "ResearchRabbit analyzes bibliographies, citations, and co-authors to guide you directly to other relevant articles. It completely revolutionized how my lab maps uncharted research fields.",
    tag: "Literature Review",
  },
  {
    name: "Danielly Fonseca",
    role: "Academic Writing Instructor & PhD Scholar",
    institution: "University of São Paulo",
    quote:
      "ResearchRabbit is one of the tools I use most when I need to map a research field, identify influential authors, and discover hidden gaps in literature without drowning in browser tabs.",
    tag: "Field Mapping",
  },
  {
    name: "Aaron Tay",
    role: "Lead Academic Librarian & Discovery Specialist",
    institution: "Singapore Management University",
    quote:
      "Iterative chaining without the clutter: ResearchRabbit provides a cleaner iterative rabbit hole flow and a far more configurable citation graph than traditional discovery engines.",
    tag: "Citation Graph",
  },
  {
    name: "Molly Thompson & Brett Porter",
    role: "Research & Instruction Librarians",
    institution: "North Carolina State University",
    quote:
      "An indispensable tool designed to help researchers visualize connections between existing research and eliminate overwhelming, dead-end literature review cycles.",
    tag: "Library Recommendation",
  },
];

export function Testimonials() {
  return (
    <section className="py-20 px-4 sm:px-6 max-w-6xl mx-auto">
      <div className="text-center max-w-2xl mx-auto mb-14">
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-gray-950">
          Loved by researchers, librarians, and scholars worldwide
        </h2>
        <p className="mt-3 text-sm sm:text-base text-gray-600">
          Discover why academic communities across the globe rely on ResearchRabbit to map their fields.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {TESTIMONIALS.map((item, idx) => (
          <div
            key={idx}
            className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-200 shadow-rr-s hover:shadow-rr-m transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <Quote className="w-6 h-6 text-tertiary/40" />
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-ui-bg text-secondary">
                  {item.tag}
                </span>
              </div>
              <p className="text-sm sm:text-base text-gray-800 leading-relaxed italic">
                &ldquo;{item.quote}&rdquo;
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-gray-100 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-turq-50 text-teal-900 font-extrabold flex items-center justify-center text-sm shrink-0">
                {item.name.charAt(0)}
              </div>
              <div className="flex flex-col">
                <span className="text-xs sm:text-sm font-bold text-gray-950">{item.name}</span>
                <span className="text-[11px] text-gray-600 font-medium">{item.role}</span>
                <span className="text-[11px] text-gray-400">{item.institution}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
