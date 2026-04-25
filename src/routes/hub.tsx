import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { 
  Share2, 
  ScanLine, 
  QrCode, 
  Smartphone, 
  Layers, 
  Shield, 
  Radio,
  ImageIcon,
  ArrowRightLeft,
  Zap
} from "lucide-react";
import { motion } from "framer-motion";

export const Route = createFileRoute("/hub")({
  head: () => ({
    meta: [
      { title: "Cross-Platform Hub — TURANT" },
      { name: "description", content: "Seamlessly bridge iOS and Android devices offline." },
    ],
  }),
  component: HubPage,
});

function HubPage() {
  return (
    <AppShell title="Mesh Hub">
      <div className="space-y-6">
        {/* Intro Section */}
        <div className="rounded-[2.5rem] bg-gradient-to-br from-info/20 to-info/5 p-6 border border-info/20">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-info text-white glow-blue">
              <ArrowRightLeft className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-xl font-black tracking-tight text-foreground">Cross-Platform</h3>
              <p className="text-[10px] font-black uppercase tracking-widest text-info">iOS ↔ Android Bridge</p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed font-medium">
            Bridging the "Walled Garden" gap. Share critical evidence across different operating systems without internet or servers.
          </p>
        </div>

        {/* Action Grid */}
        <div className="grid grid-cols-1 gap-4">
          
          {/* Optical Link (The most reliable) */}
          <Link 
            to="/scan"
            className="group relative overflow-hidden rounded-[2rem] border border-border bg-secondary/30 p-5 transition-all hover:bg-secondary/50 active:scale-98"
          >
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-foreground text-background">
                <ScanLine className="h-7 w-7" />
              </div>
              <div className="flex-1">
                <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Optical Link</h4>
                <p className="text-[11px] text-muted-foreground mt-1">Scan QR codes directly. 100% reliable across all hardware.</p>
              </div>
              <QrCode className="h-5 w-5 text-muted-foreground/30 group-hover:text-foreground transition-colors" />
            </div>
          </Link>

          {/* Gallery Import (The Bridge) */}
          <Link 
            to="/scan"
            className="group relative overflow-hidden rounded-[2rem] border border-safe/30 bg-safe/5 p-5 transition-all hover:bg-safe/10 active:scale-98"
          >
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-safe text-white glow-green">
                <ImageIcon className="h-7 w-7" />
              </div>
              <div className="flex-1">
                <h4 className="text-sm font-black uppercase tracking-widest text-safe">Gallery Import</h4>
                <p className="text-[11px] text-muted-foreground mt-1">The "Bridge". Import received photos from any share app to extract data.</p>
              </div>
              <Zap className="h-5 w-5 text-safe/30 group-hover:text-safe transition-colors" />
            </div>
          </Link>

          {/* Nearby Share (Native OS) */}
          <Link 
            to="/qr"
            className="group relative overflow-hidden rounded-[2rem] border border-alert/30 bg-alert/5 p-5 transition-all hover:bg-alert/10 active:scale-98"
          >
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-alert text-white glow-red">
                <Radio className="h-7 w-7" />
              </div>
              <div className="flex-1">
                <h4 className="text-sm font-black uppercase tracking-widest text-alert">Nearby Share</h4>
                <p className="text-[11px] text-muted-foreground mt-1">Use AirDrop (iOS) or Nearby Share (Android) for large media files.</p>
              </div>
              <Smartphone className="h-5 w-5 text-alert/30 group-hover:text-alert transition-colors" />
            </div>
          </Link>
        </div>

        {/* How it works info */}
        <div className="rounded-3xl border border-dashed border-border p-6 space-y-4">
          <h5 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Protocol Details</h5>
          
          <div className="space-y-4">
            <FeatureInfo 
              icon={Shield} 
              title="Zero Servers" 
              desc="Data never leaves your local mesh. No cloud, no tracking, no logs." 
            />
            <FeatureInfo 
              icon={Layers} 
              title="Fused Payloads" 
              desc="Metadata is baked into pixels. Even if the app is deleted, the photo remains a valid node." 
            />
          </div>
        </div>

        <div className="text-center pb-8">
           <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/40">TURANT MESH PROTOCOL v1.2.5</p>
        </div>
      </div>
    </AppShell>
  );
}

function FeatureInfo({ icon: Icon, title, desc }: { icon: any; title: string; desc: string }) {
  return (
    <div className="flex gap-3">
      <Icon className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
      <div>
        <p className="text-xs font-bold text-foreground">{title}</p>
        <p className="text-[11px] text-muted-foreground leading-relaxed mt-1">{desc}</p>
      </div>
    </div>
  );
}
