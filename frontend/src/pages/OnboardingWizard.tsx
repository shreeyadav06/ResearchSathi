import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight, BookOpen, Check, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { createProject, saveUserProfile } from "../services/firestore";
import "./Projects.css";

const RESEARCH_FIELDS = [
  "Multilingual NLP",
  "RAG & Information Retrieval",
  "Large Language Models",
  "Biomedical Literature",
  "Citation & NLI Verification",
  "Indic & Asian Languages",
  "Machine Translation",
  "Systematic Review / PRISMA",
];

export const OnboardingWizard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [selectedFields, setSelectedFields] = useState<string[]>(["Multilingual NLP", "RAG & Information Retrieval"]);
  const [projectTitle, setProjectTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const toggleField = (field: string) => {
    setSelectedFields((prev) =>
      prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field]
    );
  };

  const handleFinish = async () => {
    if (!user?.uid) return;
    setSubmitting(true);

    try {
      // 1. Mark user onboarded
      await saveUserProfile(user.uid, { isOnboarded: true });

      // 2. Create the first project
      const title = projectTitle.trim() || `${selectedFields[0] || "Scholarly"} Investigation`;
      const projectId = await createProject(user.uid, {
        title,
        description: `Literature synthesis and cross-paper matrix for ${selectedFields.join(", ")}.`,
        tags: selectedFields.slice(0, 3),
      });

      // 3. Navigate into the workspace
      navigate(`/workspace/${projectId}`);
    } catch (err) {
      console.error("Onboarding completion failed:", err);
      navigate("/projects");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rs-onboarding-container">
      <motion.div
        className="rs-onboarding-card"
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => navigate("/projects")}
            className="rs-back-btn"
            title="Back to Projects"
          >
            <ArrowLeft size={15} /> Back
          </motion.button>
        </div>

        {/* Progress Bar */}
        <div className="rs-progress-bar">
          <div className={`rs-progress-segment ${step >= 1 ? "active" : ""}`} />
          <div className={`rs-progress-segment ${step >= 2 ? "active" : ""}`} />
          <div className={`rs-progress-segment ${step >= 3 ? "active" : ""}`} />
        </div>

        <AnimatePresence mode="wait">
          {/* Step 1: Research Domains */}
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--brand-primary)", textTransform: "uppercase" }}>
                Step 1 of 3 &middot; Personalization
              </span>
              <h2 style={{ fontFamily: "var(--font-serif)", fontSize: 24, fontWeight: 700, margin: "8px 0 10px" }}>
                What are your core research disciplines?
              </h2>
              <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: 20 }}>
                ResearchSathi tailors arXiv scrapers, multilingual glossaries, and citation indices to your domain.
              </p>

              <div className="rs-tag-selector">
                {RESEARCH_FIELDS.map((field) => {
                  const isSelected = selectedFields.includes(field);
                  return (
                    <motion.button
                      key={field}
                      type="button"
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => toggleField(field)}
                      className={`rs-tag-chip ${isSelected ? "selected" : ""}`}
                    >
                      {isSelected && <Check size={14} style={{ marginRight: 6 }} />}
                      {field}
                    </motion.button>
                  );
                })}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 24 }}>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setStep(2)}
                  disabled={selectedFields.length === 0}
                  className="rs-btn rs-btn-primary"
                >
                  Continue <ArrowRight size={16} />
                </motion.button>
              </div>
            </motion.div>
          )}

          {/* Step 2: First Workspace */}
          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--brand-primary)", textTransform: "uppercase" }}>
                Step 2 of 3 &middot; Initial Project
              </span>
              <h2 style={{ fontFamily: "var(--font-serif)", fontSize: 24, fontWeight: 700, margin: "8px 0 10px" }}>
                Name your first investigation
              </h2>
              <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: 20 }}>
                Each project holds its own PDFs, synthesis matrix table, conversational memory, and TipTap manuscript.
              </p>

              <div className="rs-auth-field" style={{ marginBottom: 24 }}>
                <label>Project Title</label>
                <input
                  type="text"
                  placeholder={`e.g. ${selectedFields[0]} State-of-the-Art Analysis`}
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  autoFocus
                />
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setStep(1)}
                  className="rs-btn rs-btn-ghost"
                >
                  Back
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setStep(3)}
                  className="rs-btn rs-btn-primary"
                >
                  Continue <ArrowRight size={16} />
                </motion.button>
              </div>
            </motion.div>
          )}

          {/* Step 3: Verified Studio Preview */}
          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--brand-primary)", textTransform: "uppercase" }}>
                Step 3 of 3 &middot; Verification Protocol
              </span>
              <h2 style={{ fontFamily: "var(--font-serif)", fontSize: 24, fontWeight: 700, margin: "8px 0 10px" }}>
                You're set for hallucination-free research
              </h2>
              <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: 20 }}>
                Here is what happens inside your workspace:
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 28 }}>
                <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <div style={{ padding: 6, borderRadius: 8, background: "var(--brand-primary-subtle)", color: "var(--brand-primary)" }}>
                    <BookOpen size={18} />
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Split-Screen Literature View</h4>
                    <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
                      Read multi-paper PDFs side-by-side while authoring your manuscript.
                    </p>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <div style={{ padding: 6, borderRadius: 8, background: "rgba(34, 197, 94, 0.12)", color: "#16A34A" }}>
                    <ShieldCheck size={18} />
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>NLI Entailment & DOI Grounding</h4>
                    <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
                      Every synthesized claim is checked against source premises using DeBERTa-v3.
                    </p>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setStep(2)}
                  className="rs-btn rs-btn-ghost"
                >
                  Back
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleFinish}
                  disabled={submitting}
                  className="rs-btn rs-btn-primary"
                >
                  {submitting ? "Launching..." : "Launch Workspace"} <ArrowRight size={16} />
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
