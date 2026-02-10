import { useState } from "react";
import GroupProfile from "./screens/GroupProfile";
import PostIntake from "./screens/PostIntake";


// If you already have Results.jsx, keep this import.
// If you DON'T yet, leave it as-is for now and we’ll create Results next.
import Results from "./screens/Results";

export default function App() {
  const [step, setStep] = useState(1);

  const [groupProfile, setGroupProfile] = useState(null);
  const [postIntake, setPostIntake] = useState(null);

  function goNext() {
    setStep((s) => Math.min(3, s + 1));
  }

  function goBack() {
    setStep((s) => Math.max(1, s - 1));
  }

  return (
    <main style={{ minHeight: "100vh", background: "var(--white)" }}>
      <div
        style={{
          width: "100%",
          maxWidth: "640px",
          margin: "0 auto",
          padding: "4rem 1.25rem",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        {step === 1 && (
          <GroupProfile
            onContinue={(profile) => {
              setGroupProfile(profile);
              goNext();
            }}
          />
        )}

        {step === 2 && (
          <PostIntake
            initialValue={postIntake}
            onBack={goBack}
            onContinue={(intake) => {
              setPostIntake(intake);
              goNext();
            }}
          />
        )}

        {step === 3 && (
          <Results
            groupProfile={groupProfile}
            postIntake={postIntake}
            onBack={goBack}
            onStartOver={() => {
              setStep(1);
              // keep saved profiles in localStorage, but reset this run:
              setGroupProfile(null);
              setPostIntake(null);
            }}
          />
        )}
      </div>
    </main>
  );
}
