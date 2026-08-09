"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock3, User, LogOut } from "lucide-react";
import { useStore } from "@/components/store";
import { validateName } from "@/lib/validation";

export default function ProfilePage() {
  const { customer, updateCustomerName, logoutCustomer, ready, restrictedWords } = useStore();
  const router = useRouter();
  
  const [name, setName] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");

  useEffect(() => {
    if (ready && !customer) {
      router.replace("/login?redirect=/profile");
    } else if (customer) {
      setName(customer.name);
    }
  }, [ready, customer, router]);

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

  function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    setError("");
    const isNameValid = checkName(name);
    if (!isNameValid) {
      return;
    }
    updateCustomerName(name.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  function handleLogout() {
    logoutCustomer();
  }

  if (!ready || !customer) {
    return (
      <main className="page-shell">
        <div className="empty">
          <Clock3 size={42} style={{ margin: "0 auto 20px", display: "block" }} />
          <h2>Loading profile…</h2>
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell narrow-page">
      <div className="page-title">
        <span className="kicker">ACCOUNT SETTINGS</span>
        <h1>My Profile</h1>
        <p>Update your details and manage your session.</p>
      </div>

      <div style={{ display: "grid", gap: "24px" }}>
        <form onSubmit={handleSave} className="panel" style={{ display: "grid", gap: "18px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "10px" }}>
            <span className="brand-mark" style={{ height: "42px", width: "42px", display: "grid", placeItems: "center", border: "1px solid var(--ink)", borderRadius: "50%" }}>
              <User size={20} />
            </span>
            <h2 style={{ margin: 0, fontFamily: "Playfair Display", fontSize: "24px" }}>Profile details</h2>
          </div>

          {saved && (
            <div style={{ padding: "12px", background: "#dcefe3", color: "#277b48", borderRadius: "4px", fontSize: "14px", fontWeight: "600" }}>
              Profile updated successfully!
            </div>
          )}

          {error && (
            <p className="form-error" style={{ margin: 0 }}>
              {error}
            </p>
          )}

          <label className="field">
            Customer Name
            <input
              type="text"
              required
              placeholder="Your name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                checkName(e.target.value);
              }}
              onBlur={(e) => {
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

          <label className="field" style={{ opacity: 0.8 }}>
            Phone Number <span style={{ color: "var(--muted)", fontWeight: "normal" }}>(Permanently locked)</span>
            <input
              type="tel"
              disabled
              value={customer.phone}
              style={{ background: "#f5f5f5", cursor: "not-allowed", border: "1px solid var(--line)" }}
            />
          </label>

          <button className="primary-button" type="submit" style={{ justifySelf: "start", marginTop: "8px" }} disabled={Boolean(nameError)}>
            Save Changes
          </button>
        </form>

        <div className="panel profile-logout-panel" style={{ border: "1px solid #f1deda", background: "#fffdf8" }}>
          <div>
            <h3 style={{ margin: 0, fontFamily: "Playfair Display", fontSize: "18px" }}>Sign out of your account</h3>
            <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "var(--muted)" }}>End your current browser session without OTP.</p>
          </div>
          
          <button
            onClick={handleLogout}
            className="primary-button"
            style={{ 
              background: "#c0392b", 
              padding: "10px 18px", 
              gap: "8px", 
              fontSize: "13px"
            }}
          >
            Logout <LogOut size={14} />
          </button>
        </div>
      </div>
    </main>
  );
}
