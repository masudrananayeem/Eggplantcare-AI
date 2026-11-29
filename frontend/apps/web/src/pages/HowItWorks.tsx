import { NavLink } from "react-router-dom";
import { ArrowRight, Camera, ClipboardCheck, Cpu, Database, Layers, UploadCloud } from "lucide-react";
import { PageHeading } from "../components/ui";

const steps = [
  { icon: <Camera/>, t: "Photograph one leaf", d: "Take a sharp daylight photo of a single eggplant leaf in the field. A natural background is fine." },
  { icon: <UploadCloud/>, t: "Private upload", d: "The original photo goes to your private storage folder. Only you (and the server) can read it." },
  { icon: <Database/>, t: "Server reads the stored file", d: "The API checks your sign-in, reads that exact file, verifies it is a real JPG/PNG/WebP image and records its SHA-256 fingerprint." },
  { icon: <Layers/>, t: "Frozen preprocessing", d: "The model server corrects phone rotation (EXIF), resizes with the same settings used in training and normalizes the colours." },
  { icon: <Cpu/>, t: "Three models, one vote", d: "MobileNetV3-Small, EfficientNet-B0 and ConvNeXt-Tiny each give a probability for every class; the probabilities are averaged (uniform soft voting)." },
  { icon: <ClipboardCheck/>, t: "Honest result", d: "You see the averaged probabilities, each model's own answer and warnings when the models disagree or are unsure. The record is saved to your history." }
];

export default function HowItWorks() {
  return <div className="max-w-5xl mx-auto space-y-7">
    <PageHeading eyebrow="Workflow" title="How EggplantCare AI works" text="From a field photo to a saved, traceable screening record."/>
    <ol className="grid md:grid-cols-2 gap-4">{steps.map((s, i) => <li key={s.t} className="panel p-6 list-none">
      <div className="flex items-center justify-between"><span className="text-xs font-extrabold tracking-widest text-leaf">STEP {String(i + 1).padStart(2, "0")}</span><span className="w-11 h-11 rounded-xl bg-mint text-forest grid place-items-center">{s.icon}</span></div>
      <h2 className="font-bold text-lg mt-5">{s.t}</h2><p className="text-sm text-slate-500 leading-6 mt-2">{s.d}</p>
    </li>)}</ol>
    <div className="rounded-2xl bg-[#eef6ef] p-6">
      <h2 className="font-bold text-forest">Important limitations</h2>
      <ul className="list-disc pl-5 text-sm text-slate-600 mt-3 space-y-2">
        <li>The output is a screening estimate, not a confirmed diagnosis.</li>
        <li>Only three classes exist: Healthy, Fungal leaf disease and Mosaic Virus. Every photo is forced into one of them.</li>
        <li>The models were trained on white-background images; field performance is what the thesis is testing, so treat field results with care.</li>
        <li>Probabilities are not calibrated and depend on photo quality.</li>
      </ul>
    </div>
    <NavLink to="/detect" className="btn-primary inline-flex items-center gap-2">Start a leaf scan <ArrowRight size={16}/></NavLink>
  </div>;
}
