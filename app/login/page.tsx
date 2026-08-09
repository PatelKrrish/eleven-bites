"use client";

import { FormEvent, useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Coffee } from "lucide-react";
import { useStore } from "@/components/store";
import { validatePhone, validateName } from "@/lib/validation";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") || "/";

  const { customer, customers, loginCustomer, registerCustomer, ready, restrictedWords } = useStore();

  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [name, setName] = useState("");
  
  const [step, setStep] = useState<"phone" | "otp" | "register">("phone");
  const [generatedOtp, setGeneratedOtp] = useState("");
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");

  // If already logged in, redirect right away
  useEffect(() => {
    if (ready && customer) {
      router.replace(redirect);
    }
  }, [ready, customer, router, redirect]);

  function handleSendOtp(e: FormEvent) {
    e.preventDefault();
    setError("");
    const check = validatePhone(phone);
    if (!check.isValid) {
      setError(check.error || "Invalid phone number.");
      return;
    }
    // Generate a random 4 digit code
    const code = String(Math.floor(1000 + Math.random() * 9000));
    setGeneratedOtp(code);
    setStep("otp");
  }

  function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (otp !== generatedOtp) {
      setError("Invalid OTP code. Please check and try again.");
      return;
    }
    
    // Check if customer exists
    const exists = customers.some(c => c.phone === phone);
    if (exists) {
      loginCustomer(phone);
    } else {
      setStep("register");
    }
  }

  function checkName(val: string) {
    if (!val.trim()) {
      setNameError("");
      return true;
    }
    const check = validateName(val, restrictedWords);
    if (!check.isValid) {
      setNameError(check.error || "Invalid name.");
      return false;
    } else {
      setNameError("");
      return true;
    }
  }

  function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError("");
    const isNameValid = checkName(name);
    if (!isNameValid) {
      return;
    }
    registerCustomer(phone, name.trim());
  }

  if (!ready) {
    return (
      <main className="page-shell narrow-page">
        <div className="empty">
          <h2>Loading…</h2>
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell narrow-page" style={{ display: "grid", placeItems: "center", minHeight: "calc(100vh - 150px)" }}>
      <div className="panel" style={{ width: "100%", maxWidth: "440px", padding: "40px 30px" }}>
        <div style={{ textAlign: "center", marginBottom: "28px" }}>
          <span className="brand-mark" style={{ margin: "0 auto 16px", height: "54px", width: "54px", display: "grid", placeItems: "center", border: "1px solid var(--ink)", borderRadius: "50%" }}>
            <Coffee size={28} />
          </span>
          <h1 style={{ fontFamily: "Playfair Display", fontSize: "32px", margin: "0 0 8px", lineHeight: "1.2" }}>Customer Login</h1>
          <p style={{ color: "var(--muted)", fontSize: "14px", margin: 0 }}>
            {step === "phone" && "Enter your mobile number to sign in or register."}
            {step === "otp" && `We've sent a code to ${phone}.`}
            {step === "register" && "Setup your customer profile to place orders."}
          </p>
        </div>

        {error && (
          <p className="form-error" style={{ marginBottom: "20px" }}>
            {error}
          </p>
        )}

        {step === "phone" && (
          <form onSubmit={handleSendOtp} style={{ display: "grid", gap: "18px" }}>
            <label className="field">
              Phone number
              <input
                type="tel"
                required
                placeholder="e.g. 9876543210"
                pattern="[6-9][0-9]{9}"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                title="Please enter a valid 10-digit Indian phone number starting with 6-9."
              />
            </label>
            <button className="primary-button full-button" type="submit">
              Send OTP
            </button>
          </form>
        )}

        {step === "otp" && (
          <form onSubmit={handleVerifyOtp} style={{ display: "grid", gap: "18px" }}>
            <label className="field">
              Enter OTP
              <input
                type="text"
                required
                maxLength={4}
                placeholder="4-digit OTP"
                value={otp}
                onChange={e => setOtp(e.target.value)}
              />
            </label>
            
            <div style={{ padding: "12px", background: "var(--cream)", border: "1px dashed var(--line)", borderRadius: "4px", fontSize: "13px", textAlign: "center", color: "var(--ink)", fontWeight: 600 }}>
              Demo Verification Code: <span style={{ color: "var(--orange)", fontSize: "16px", fontWeight: "bold" }}>{generatedOtp}</span>
            </div>

            <button className="primary-button full-button" type="submit">
              Verify OTP
            </button>
            <button 
              type="button" 
              className="text-button" 
              onClick={() => setStep("phone")} 
              style={{ background: "transparent", border: 0, padding: 0, marginTop: "8px" }}
            >
              Change phone number
            </button>
          </form>
        )}

        {step === "register" && (
          <form onSubmit={handleRegister} style={{ display: "grid", gap: "18px" }}>
            <label className="field">
              Your Name
              <input
                type="text"
                required
                placeholder="John Doe"
                value={name}
                onChange={e => {
                  setName(e.target.value);
                  checkName(e.target.value);
                }}
                onBlur={e => {
                  checkName(e.target.value);
                }}
                style={nameError ? { borderColor: "var(--red, #c0392b)" } : {}}
              />
              {nameError && (
                <span style={{ color: "var(--red, #c0392b)", fontSize: "12px", marginTop: "4px", display: "block", fontWeight: 500 }}>
                  {nameError}
                </span>
              )}
            </label>
            <button className="primary-button full-button" type="submit" disabled={Boolean(nameError)}>
              Complete Account Setup
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <main className="page-shell narrow-page">
        <div className="empty">
          <h2>Loading…</h2>
        </div>
      </main>
    }>
      <LoginForm />
    </Suspense>
  );
}
