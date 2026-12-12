
"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import dynamic from "next/dynamic";
import {
  createGenerationJob,
  createImageGenerationJob,
  getGenerationStatus,
  getModelDownloadUrl,
  type GenerationJob,
} from "../lib/api";

const ModelViewer = dynamic(
  () => import("../components/ModelViewer"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[420px] items-center justify-center text-sm text-gray-400">
        Loading 3D viewer...
      </div>
    ),
  }
);

type GenerationMode = "text" | "image";

export default function Home() {
  const [mode, setMode] = useState<GenerationMode>("text");
  const [prompt, setPrompt] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [job, setJob] = useState<GenerationJob | null>(null);
  const [modelUrl, setModelUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Create and clean up the selected image preview URL.
  useEffect(() => {
    if (!selectedImage) {
      setPreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(selectedImage);
    setPreviewUrl(url);

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedImage]);

  function resetGeneration() {
    setJob(null);
    setModelUrl(null);
    setError("");
    setLoading(false);
  }

  function handleModeChange(nextMode: GenerationMode) {
    if (loading || mode === nextMode) return;

    setMode(nextMode);
    setPrompt("");
    setSelectedImage(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    resetGeneration();
  }

  function handleImageChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];

    if (!file) return;

    // Clear the previous selection before validating the new file.
    setSelectedImage(null);
    resetGeneration();

    const validTypes = ["image/png", "image/jpeg"];

    if (!validTypes.includes(file.type)) {
      e.target.value = "";
      setError("Please upload a PNG or JPG image.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      e.target.value = "";
      setError("Image size must be 10 MB or less.");
      return;
    }

    setSelectedImage(file);
  }

  async function handleGenerate() {
    if (loading) return;

    if (mode === "text" && prompt.trim().length < 5) {
      setError("Please enter at least 5 characters.");
      return;
    }

    if (mode === "image" && !selectedImage) {
      setError("Please upload an image first.");
      return;
    }

    setLoading(true);
    setError("");
    setModelUrl(null);
    setJob(null);

    try {
      const newJob =
        mode === "text"
          ? await createGenerationJob(prompt.trim())
          : await createImageGenerationJob(selectedImage!);

      setJob(newJob);

      // Handle an API response that is already completed or failed.
      if (newJob.status === "completed") {
        setModelUrl(getModelDownloadUrl(newJob.job_id));
        setLoading(false);
      } else if (newJob.status === "failed") {
        setError(
          newJob.error_message ||
            "3D generation failed. Please try again later."
        );
        setLoading(false);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to start generation."
      );
      setLoading(false);
    }
  }

  // Poll the backend while the job is pending or processing.
  useEffect(() => {
    const jobId = job?.job_id;
    const jobStatus = job?.status;

    if (
      !jobId ||
      (jobStatus !== "pending" && jobStatus !== "processing")
    ) {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    async function pollGenerationStatus() {
      try {
        const updatedJob = await getGenerationStatus(jobId!);

        if (cancelled) return;

        setJob(updatedJob);
        setError("");

        if (updatedJob.status === "completed") {
          setModelUrl(getModelDownloadUrl(updatedJob.job_id));
          setLoading(false);
          return;
        }

        if (updatedJob.status === "failed") {
          setError(
            updatedJob.error_message ||
              "3D generation failed. Please try again later."
          );
          setLoading(false);
          return;
        }

        // Continue checking while the job is active.
        timer = setTimeout(pollGenerationStatus, 3000);
      } catch (err) {
        if (cancelled) return;

        setError(
          err instanceof Error
            ? `Temporary status check issue: ${err.message}`
            : "Unable to check generation status. Retrying..."
        );

        // Retry after a temporary network/API failure.
        timer = setTimeout(pollGenerationStatus, 5000);
      }
    }

    timer = setTimeout(pollGenerationStatus, 3000);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [job?.job_id, job?.status]);

  const statusColor =
    job?.status === "completed"
      ? "text-emerald-400"
      : job?.status === "failed"
      ? "text-red-400"
      : job?.status === "processing"
      ? "text-violet-400"
      : "text-amber-400";

  const statusText = job?.status
    ? job.status.charAt(0).toUpperCase() + job.status.slice(1)
    : "Waiting for request";

  const generationType =
    job?.generation_type === "image"
      ? "Image-to-3D"
      : job?.generation_type === "text"
      ? "Text-to-3D"
      : mode === "image"
      ? "Image-to-3D"
      : "Text-to-3D";

  return (
    <main className="min-h-screen bg-[#090d18] text-white">
      <div className="flex min-h-screen">

        {/* Sidebar */}
        <aside className="hidden w-64 shrink-0 border-r border-white/10 bg-[#0d1322] p-6 lg:flex lg:flex-col">
          <div className="mb-12 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600 text-xl font-bold">
              P
            </div>

            <div>
              <h1 className="text-xl font-bold">PolyGen</h1>
              <p className="text-xs text-gray-500">AI 3D Workspace</p>
            </div>
          </div>

          <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-gray-500">
            Workspace
          </p>

          <nav className="space-y-2">
            <div className="rounded-xl bg-violet-600/15 px-4 py-3 text-sm font-medium text-violet-300">
              ✦ Create Asset
            </div>

            <a
              href="/history"
              className="block rounded-xl px-4 py-3 text-sm text-gray-400 transition hover:bg-white/5 hover:text-white"
            >
              ◷ Generation History
            </a>
          </nav>

          <div className="mt-auto rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-sm font-semibold">PolyGen Engine</p>

            <p className="mt-2 text-xs text-gray-500">
              Text-to-3D and Image-to-3D generation
            </p>

            <div className="mt-3 flex items-center gap-2 text-xs text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              API integration enabled
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <section className="min-w-0 flex-1">

          {/* Header */}
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-5 md:px-10">
            <div>
              <h2 className="text-lg font-semibold">AI Workspace</h2>

              <p className="text-xs text-gray-500">
                Create your imagination in 3D
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="rounded-full border border-white/10 px-3 py-2 text-xs text-gray-400">
                Free Workspace
              </span>

              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-600 font-semibold">
                S
              </div>
            </div>
          </header>

          <div className="mx-auto max-w-7xl p-6 md:p-10">

            {/* Page Heading */}
            <div className="mb-8">
              <p className="mb-2 text-sm font-medium text-violet-400">
                GENERATIVE AI · TEXT TO 3D · IMAGE TO 3D
              </p>

              <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
                Bring your ideas to{" "}
                <span className="text-violet-400">life.</span>
              </h1>

              <p className="mt-3 text-sm text-gray-400">
                Generate interactive 3D models from text prompts or images.
              </p>
            </div>

            {/* Generation Workspace */}
            <div className="mb-8 rounded-2xl border border-white/10 bg-[#111827] p-5 md:p-7">

              <div className="mb-6">
                <h2 className="mb-4 font-semibold">
                  Choose Generation Mode
                </h2>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => handleModeChange("text")}
                    disabled={loading}
                    className={`rounded-xl border p-4 text-left transition ${
                      mode === "text"
                        ? "border-violet-500 bg-violet-600/15 text-violet-300"
                        : "border-white/10 bg-[#090d18] text-gray-400 hover:bg-white/5"
                    }`}
                  >
                    <span className="block text-lg">✦</span>

                    <span className="mt-2 block text-sm font-semibold">
                      Text-to-3D
                    </span>

                    <span className="mt-1 block text-xs text-gray-500">
                      Generate using a description
                    </span>
                  </button>

                  <button
                    onClick={() => handleModeChange("image")}
                    disabled={loading}
                    className={`rounded-xl border p-4 text-left transition ${
                      mode === "image"
                        ? "border-violet-500 bg-violet-600/15 text-violet-300"
                        : "border-white/10 bg-[#090d18] text-gray-400 hover:bg-white/5"
                    }`}
                  >
                    <span className="block text-lg">▧</span>

                    <span className="mt-2 block text-sm font-semibold">
                      Image-to-3D
                    </span>

                    <span className="mt-1 block text-xs text-gray-500">
                      Generate using an uploaded image
                    </span>
                  </button>
                </div>
              </div>

              <div className="mb-5 flex items-center justify-between">
                <h2 className="font-semibold">Create a 3D Model</h2>

                <span className="text-xs text-violet-400">
                  {mode === "text" ? "TEXT PROMPT" : "IMAGE UPLOAD"}
                </span>
              </div>

              {mode === "text" ? (
                <>
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Describe your 3D model... Example: A futuristic red sports car with aerodynamic body, detailed wheels and metallic finish."
                    maxLength={500}
                    rows={4}
                    disabled={loading}
                    className="w-full resize-none rounded-xl border border-white/10 bg-[#090d18] p-4 text-sm text-white outline-none transition placeholder:text-gray-600 focus:border-violet-500"
                  />

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-gray-500">
                      Be descriptive for better 3D results.
                    </p>

                    <p className="text-xs text-gray-500">
                      {prompt.length}/500
                    </p>
                  </div>
                </>
              ) : (
                <div>
                  <label className="mb-3 block text-sm text-gray-300">
                    Upload an image of the object
                  </label>

                  <div className="rounded-xl border border-dashed border-white/20 bg-[#090d18] p-5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={handleImageChange}
                      disabled={loading}
                      className="block w-full text-sm text-gray-400 file:mr-4 file:rounded-lg file:border-0 file:bg-violet-600 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-violet-500"
                    />

                    <p className="mt-3 text-xs text-gray-500">
                      Supported formats: PNG, JPG · Maximum size: 10 MB
                    </p>
                  </div>

                  {previewUrl && selectedImage && (
                    <div className="mt-5 rounded-xl border border-white/10 bg-[#090d18] p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <p className="text-sm font-medium text-gray-300">
                          Image Preview
                        </p>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedImage(null);

                            if (fileInputRef.current) {
                              fileInputRef.current.value = "";
                            }

                            resetGeneration();
                          }}
                          disabled={loading}
                          className="text-xs text-red-400 hover:text-red-300"
                        >
                          Remove image
                        </button>
                      </div>

                      <img
                        src={previewUrl}
                        alt="Selected image preview"
                        className="max-h-64 max-w-full rounded-lg object-contain"
                      />

                      <p className="mt-3 break-all text-xs text-gray-500">
                        {selectedImage.name} ·{" "}
                        {(selectedImage.size / (1024 * 1024)).toFixed(2)} MB
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Action Buttons */}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={
                    loading ||
                    (mode === "text" && prompt.trim().length < 5) ||
                    (mode === "image" && !selectedImage)
                  }
                  className="rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {loading
                    ? "Generating..."
                    : mode === "text"
                    ? "✦ Generate 3D Asset"
                    : "✦ Generate 3D from Image"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPrompt("");
                    setSelectedImage(null);

                    if (fileInputRef.current) {
                      fileInputRef.current.value = "";
                    }

                    resetGeneration();
                  }}
                  disabled={loading}
                  className="rounded-xl border border-white/10 px-5 py-3 text-sm text-gray-400 transition hover:bg-white/5 disabled:opacity-40"
                >
                  Clear
                </button>
              </div>

              {/* Error Message */}
              {error && (
                <p className="mt-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
                  {error}
                </p>
              )}

              {/* Processing Information */}
              {loading && (
                <div className="mt-5 rounded-xl border border-violet-500/20 bg-violet-500/5 p-4">
                  <div className="flex items-center gap-3">
                    <div className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-violet-400/20 border-t-violet-400" />

                    <div>
                      <p className="text-sm font-semibold text-violet-300">
                        {job?.status === "pending"
                          ? "Preparing your request..."
                          : mode === "image"
                          ? "AI is converting your image into a 3D model..."
                          : "AI is processing your 3D generation request..."}
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        This may take a few minutes. Please keep this page open.
                      </p>
                    </div>
                  </div>

                  {/* Indeterminate progress animation */}
                  <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full w-1/3 animate-pulse rounded-full bg-violet-500" />
                  </div>

                  <p className="mt-2 text-right text-[10px] text-gray-500">
                    Processing · Waiting for AI engine response
                  </p>
                </div>
              )}
            </div>

            {/* Preview and Status */}
            <div className="grid gap-6 xl:grid-cols-[1fr_300px]">

              {/* 3D Preview */}
              <div className="min-w-0 rounded-2xl border border-white/10 bg-[#111827] p-5">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h2 className="font-semibold">3D Preview</h2>

                    <p className="mt-1 text-xs text-gray-500">
                      Interactive GLB model viewer
                    </p>
                  </div>

                  <span className="rounded-lg bg-white/5 px-3 py-2 text-xs text-gray-400">
                    GLB Preview
                  </span>
                </div>

                {modelUrl ? (
                  <ModelViewer modelUrl={modelUrl} />
                ) : (
                  <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#090d18] p-6 text-center">
                    <div className="mb-5 flex h-24 w-24 items-center justify-center rounded-3xl border border-violet-500/20 bg-violet-500/10 text-5xl">
                      ◈
                    </div>

                    <h3 className="font-medium text-gray-300">
                      {loading
                        ? "Creating your 3D model..."
                        : "Your 3D canvas is ready"}
                    </h3>

                    <p className="mt-2 max-w-sm text-xs leading-6 text-gray-500">
                      {loading
                        ? "The generation engine is processing your request."
                        : "Submit a prompt or upload an image to generate and preview your 3D model here."}
                    </p>
                  </div>
                )}

                {modelUrl && (
                  <a
                    href={modelUrl}
                    download
                    className="mt-4 inline-block rounded-lg border border-white/10 px-4 py-2 text-xs text-violet-300 transition hover:bg-white/5"
                  >
                    Download GLB Asset ↓
                  </a>
                )}
              </div>

              {/* Status Panel */}
              <div className="rounded-2xl border border-white/10 bg-[#111827] p-5">
                <h2 className="font-semibold">Generation Status</h2>

                <div className="mt-5 rounded-xl border border-white/10 bg-[#090d18] p-4">
                  <p className="text-xs text-gray-500">CURRENT STATUS</p>

                  <div className="mt-3 flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${statusColor.replace(
                        "text-",
                        "bg-"
                      )}`}
                    />

                    <span className={`text-sm ${statusColor}`}>
                      {statusText}
                    </span>
                  </div>
                </div>

                <div className="mt-6 space-y-4">
                  <div>
                    <p className="text-xs text-gray-500">Generation Type</p>

                    <p className="mt-1 text-sm">
                      {generationType}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">Output Format</p>
                    <p className="mt-1 text-sm">GLB / GLTF</p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">Job ID</p>

                    <p className="mt-1 break-all text-xs text-gray-400">
                      {job?.job_id || "No active job"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">Recent Asset</p>

                    <p className="mt-1 text-sm text-gray-400">
                      {modelUrl
                        ? "3D model generated"
                        : "No asset available"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <footer className="mt-10 border-t border-white/10 pt-5 text-center text-xs text-gray-600">
              PolyGen · Generative Text-to-3D and Image-to-3D Asset Pipeline
            </footer>

          </div>
        </section>
      </div>
    </main>
  );
}
