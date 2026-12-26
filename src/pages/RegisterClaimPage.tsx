import { useMemo, useRef, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { Icon } from '../components/Icon';
import { useClaimFlow } from '../context/ClaimFlowContext';
import { MEMBER_LOOKUP_DB, NETWORK_HOSPITALS, ROOM_CATEGORIES } from '../data/seedData';
import { formatINR } from '../lib/format';

const STEP_LABELS = [
  '1. Member',
  '2. Policy',
  '3. Hospital',
  '4. Diagnosis',
  '5. Treatment',
  '6. Estimate',
  '7. Docs',
  '8. Review',
  '9. Submit',
];

export function RegisterClaimPage() {
  const { navigate, registerNewClaim, darkMode, toggleDarkMode, pushToast } = useClaimFlow();
  const [step, setStep] = useState(1);
  const [memberIdInput, setMemberIdInput] = useState('AM40021877');
  const [admissionDate, setAdmissionDate] = useState('2026-12-26');
  const [mobileInput, setMobileInput] = useState('+91 98491 44210');
  const [hospitalIdx, setHospitalIdx] = useState(0);
  const [treatingDoctor, setTreatingDoctor] = useState('Dr. Srinivas Rao (Cardiology)');
  const [roomIdx, setRoomIdx] = useState(0);
  const [diagnosis, setDiagnosis] = useState('Acute Coronary Syndrome — Unstable Angina (I20.0)');
  const [treatmentLine, setTreatmentLine] = useState('Surgical / Interventional (CAG + PTCA)');
  const [estimatedRaw, setEstimatedRaw] = useState('185000');
  const [uploadedFiles, setUploadedFiles] = useState<
    { fileName: string; sizeLabel: string; docType: string }[]
  >([
    { fileName: 'PreAuth_Request_Form.pdf', sizeLabel: '1.2 MB', docType: 'Pre-Auth Form' },
    { fileName: 'Member_ID_Card.png', sizeLabel: '0.4 MB', docType: 'ID Proof' },
  ]);
  const [submittedClaimNumber, setSubmittedClaimNumber] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const matchedMember = useMemo(() => {
    const q = memberIdInput.trim().toLowerCase();
    const byId = MEMBER_LOOKUP_DB.find((m) => m.memberId.toLowerCase() === q);
    if (byId) return byId;
    const digits = mobileInput.replace(/\D/g, '');
    const byMobile = MEMBER_LOOKUP_DB.find(
      (m) => digits.length >= 6 && m.mobile.replace(/\D/g, '').endsWith(digits.slice(-6)),
    );
    return byMobile || MEMBER_LOOKUP_DB[0];
  }, [memberIdInput, mobileInput]);

  const selectedHospital = NETWORK_HOSPITALS[hospitalIdx] || NETWORK_HOSPITALS[0];
  const selectedRoom = ROOM_CATEGORIES[roomIdx] || ROOM_CATEGORIES[0];
  const estimatedAmount = Math.max(0, Number(estimatedRaw.replace(/[^0-9.]/g, '')) || 0);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const added = files.map((f) => ({
      fileName: f.name,
      sizeLabel: `${Math.max(0.1, f.size / (1024 * 1024)).toFixed(1)} MB`,
      docType: f.name.toLowerCase().includes('report') ? 'Investigation Report' : 'Pre-Auth Form',
    }));
    setUploadedFiles((prev) => [...prev, ...added]);
    pushToast('success', `${added.length} document(s) attached.`);
    e.target.value = '';
  };

  const handleSubmitClaim = async () => {
    const created = await registerNewClaim(
      {
        memberId: matchedMember.memberId,
        memberName: matchedMember.memberName,
        relation: matchedMember.relation,
        genderAge: matchedMember.genderAge.includes('Female')
          ? `${matchedMember.genderAge.match(/\d+/)?.[0] || '30'}F`
          : `${matchedMember.genderAge.match(/\d+/)?.[0] || '38'}M`,
        corporate: matchedMember.corporate,
        employeeNo: matchedMember.employeeNo,
        coverWindow: matchedMember.coverWindow,
        policyNumber: matchedMember.policyNumber,
        insurer: matchedMember.insurer,
        hospital: selectedHospital.name,
        rohiniId: selectedHospital.rohiniId,
        treatingDoctor,
        roomCategory: selectedRoom.label.split(' (')[0],
        roomRentPerDay: selectedRoom.rate,
        roomRentLimitPerDay: matchedMember.roomRentLimitPerDay,
        totalSumInsured: matchedMember.totalSumInsured,
        availableFloater: matchedMember.availableFloater,
        admissionDate,
        diagnosis,
        treatmentLine,
        estimatedAmount,
        initialApprovedAmount: 0,
        finalApprovedAmount: 0,
        coPayPercent: matchedMember.coPayPercent,
        stage: 'Under Review',
        slaMinutesElapsed: 1,
        slaPaused: false,
        denialReason: '',
        notes: `Registered via 9-step wizard for ${selectedHospital.shortName}.`,
        branch: 'Begumpet HQ',
      },
      uploadedFiles,
    );
    setSubmittedClaimNumber(created.claimNumber);
    setStep(9);
  };

  const handleNext = () => {
    if (step === 8) {
      void handleSubmitClaim();
      return;
    }
    setStep((s) => Math.min(9, s + 1));
  };

  return (
    <AppShell
      topbarLeft={
        <div className="flex items-center gap-2 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <button type="button" onClick={() => navigate('dashboard')} className="hover:underline">
            Claims
          </button>
          <Icon name="chevron_right" className="text-[16px]" />
          <span className="font-label text-light-on-surface dark:text-dark-on-surface truncate">
            Register Cashless Request
          </span>
        </div>
      }
      topbarRight={
        <div className="flex items-center gap-gutter-sm">
          <span className="hidden sm:inline-block px-3 py-1 rounded-full bg-success-container text-on-success-container font-mono text-mono-md tabular-nums whitespace-nowrap">
            SLA Timer: 00:42 / 60:00
          </span>
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label="Toggle dark mode"
            className="w-10 h-10 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-center"
          >
            <Icon name={darkMode ? 'light_mode' : 'dark_mode'} className="text-[20px]" />
          </button>
        </div>
      }
    >
      <main className="p-gutter-lg max-w-6xl w-full mx-auto flex flex-col gap-gutter-lg">
        {/* 9-Step Horizontal Stepper */}
        <section className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-sm">
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
            {STEP_LABELS.map((label, idx) => {
              const s = idx + 1;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    if (s === 9 && !submittedClaimNumber) {
                      void handleSubmitClaim();
                    } else {
                      setStep(s);
                    }
                  }}
                  className={`p-2 rounded-md font-label text-label-sm text-center whitespace-nowrap transition-colors ${
                    s === step
                      ? 'bg-light-primary text-light-on-primary'
                      : s < step
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Left: Active Step Form */}
          <div className="lg:col-span-8 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-lg">
            {step === 1 && (
              <section className="flex flex-col gap-gutter-md">
                <div>
                  <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                    Step 1: Search &amp; Verify Member Cover
                  </h1>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Search by Member ID (try AM40021877, AM40029104, AM40035211), Corporate + Name,
                    or Mobile.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Member ID</span>
                    <input
                      type="text"
                      value={memberIdInput}
                      onChange={(e) => setMemberIdInput(e.target.value)}
                      className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low px-3 py-2 font-mono text-mono-md"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Date of Admission</span>
                    <input
                      type="date"
                      value={admissionDate}
                      onChange={(e) => setAdmissionDate(e.target.value)}
                      className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low px-3 py-2 font-body text-body-md"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Mobile Number</span>
                    <input
                      type="tel"
                      value={mobileInput}
                      onChange={(e) => setMobileInput(e.target.value)}
                      className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low px-3 py-2 font-mono text-mono-md"
                    />
                  </label>
                </div>

                {/* Verified Member Card */}
                <div className="rounded-md bg-success-container/70 dark:bg-success/20 border border-success p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                  <div className="flex items-start gap-3">
                    <Icon name="verified_user" className="text-success text-[24px] shrink-0" />
                    <div>
                      <div className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                        {matchedMember.memberName} ({matchedMember.relation} •{' '}
                        {matchedMember.genderAge})
                      </div>
                      <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {matchedMember.corporate} • Emp No: {matchedMember.employeeNo} • Cover:{' '}
                        {matchedMember.coverWindow}
                      </div>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-success text-on-success font-label text-label-sm self-start sm:self-center whitespace-nowrap">
                    IN FORCE ON ADMISSION
                  </span>
                </div>
              </section>
            )}

            {step === 2 && (
              <section className="flex flex-col gap-gutter-md">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Step 2: Policy &amp; Floater Balance
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md font-body text-body-md">
                  <div className="p-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container">
                    <div className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Policy Number
                    </div>
                    <div className="font-mono text-mono-md">{matchedMember.policyNumber}</div>
                  </div>
                  <div className="p-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container">
                    <div className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Insurer
                    </div>
                    <div className="font-label">{matchedMember.insurer}</div>
                  </div>
                  <div className="p-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container">
                    <div className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Room Rent Limit
                    </div>
                    <div className="font-mono text-mono-md">{matchedMember.roomRentLimitLabel}</div>
                  </div>
                  <div className="p-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container">
                    <div className="text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Co-Pay Rule
                    </div>
                    <div className="font-mono text-mono-md">{matchedMember.coPayLabel}</div>
                  </div>
                </div>
              </section>
            )}

            {step === 3 && (
              <section className="flex flex-col gap-gutter-md">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Step 3: Network Hospital Verification
                </h2>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg">Select Network Hospital</span>
                  <select
                    value={hospitalIdx}
                    onChange={(e) => setHospitalIdx(Number(e.target.value))}
                    className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low px-3 py-2.5 font-body text-body-md"
                  >
                    {NETWORK_HOSPITALS.map((h, i) => (
                      <option key={h.rohiniId} value={i}>
                        {h.name} (ROHINI: {h.rohiniId}) — {h.status}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Treating Doctor</span>
                    <input
                      type="text"
                      value={treatingDoctor}
                      onChange={(e) => setTreatingDoctor(e.target.value)}
                      className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low px-3 py-2"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-lg">Room Category</span>
                    <select
                      value={roomIdx}
                      onChange={(e) => setRoomIdx(Number(e.target.value))}
                      className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low px-3 py-2"
                    >
                      {ROOM_CATEGORIES.map((r, i) => (
                        <option key={r.label} value={i}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>
            )}

            {step === 4 && (
              <section className="flex flex-col gap-gutter-md">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Step 4: Diagnosis &amp; ICD-10
                </h2>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg">Provisional Diagnosis</span>
                  <input
                    type="text"
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low px-3 py-2.5"
                  />
                </label>
              </section>
            )}

            {step === 5 && (
              <section className="flex flex-col gap-gutter-md">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Step 5: Planned Treatment
                </h2>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg">Line of Treatment</span>
                  <select
                    value={treatmentLine}
                    onChange={(e) => setTreatmentLine(e.target.value)}
                    className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low px-3 py-2.5"
                  >
                    <option>Surgical / Interventional (CAG + PTCA)</option>
                    <option>Medical Management</option>
                    <option>Intensive Care / Critical Care</option>
                    <option>Daycare Procedure</option>
                  </select>
                </label>
              </section>
            )}

            {step === 6 && (
              <section className="flex flex-col gap-gutter-md">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Step 6: Hospital Cost Estimate
                </h2>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-lg">Total Estimated Amount (₹)</span>
                  <input
                    type="number"
                    min={0}
                    value={estimatedRaw}
                    onChange={(e) => setEstimatedRaw(e.target.value)}
                    className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low px-3 py-2.5 font-mono text-mono-md tabular-nums"
                  />
                </label>
                {estimatedAmount > matchedMember.availableFloater && (
                  <div className="p-3 rounded-md bg-warning-container text-on-warning-container font-body text-body-sm">
                    Estimate exceeds available floater balance of{' '}
                    {formatINR(matchedMember.availableFloater)}. Senior MO review required.
                  </div>
                )}
              </section>
            )}

            {step === 7 && (
              <section className="flex flex-col gap-gutter-md">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Step 7: Upload Pre-Auth Documents (Max 15 MB)
                </h2>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full rounded-lg border-2 border-dashed border-light-primary bg-light-secondary-container/40 dark:bg-dark-secondary-container/30 p-gutter-xl text-center hover:bg-light-secondary-container/70 transition-colors"
                >
                  <Icon name="cloud_upload" className="text-light-primary dark:text-dark-primary text-[36px]" />
                  <div className="font-label text-label-lg mt-2 text-light-on-surface dark:text-dark-on-surface">
                    Click to attach Pre-Auth Form, ID Proof &amp; Investigation Reports
                  </div>
                  <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    MIME-verified PDF, JPG, PNG up to 15 MB each
                  </div>
                </button>
                <div className="flex flex-col gap-2">
                  {uploadedFiles.map((f, idx) => (
                    <div
                      key={`${f.fileName}-${idx}`}
                      className="flex items-center justify-between p-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container font-body text-body-sm"
                    >
                      <span className="font-label text-light-on-surface dark:text-dark-on-surface truncate">
                        {f.fileName}
                      </span>
                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono shrink-0">
                        {f.sizeLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {step === 8 && (
              <section className="flex flex-col gap-gutter-md">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Step 8: Final Pre-Registration Review
                </h2>
                <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container font-body text-body-md flex flex-col gap-2">
                  <div>
                    <strong>Member:</strong> {matchedMember.memberId} ({matchedMember.memberName})
                  </div>
                  <div>
                    <strong>Hospital:</strong> {selectedHospital.shortName}
                  </div>
                  <div>
                    <strong>Diagnosis:</strong> {diagnosis}
                  </div>
                  <div>
                    <strong>Estimate:</strong>{' '}
                    <span className="font-mono tabular-nums">{formatINR(estimatedAmount)}</span> •{' '}
                    <strong>Available Balance:</strong>{' '}
                    <span className="font-mono tabular-nums">
                      {formatINR(matchedMember.availableFloater)}
                    </span>
                  </div>
                </div>
              </section>
            )}

            {step === 9 && (
              <section className="flex flex-col items-center text-center gap-gutter-md py-gutter-md">
                <Icon name="task_alt" className="text-success text-[44px]" />
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Claim Registered: {submittedClaimNumber || 'AM-HYD-2627-04201'}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Gap-free sequential claim number issued for Begumpet Branch. Routed to Medical
                  Officer queue.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('claim-details', submittedClaimNumber || undefined)}
                  className="px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Open Claim Details
                </button>
              </section>
            )}

            {/* Wizard Footer Controls */}
            {step < 9 && (
              <div className="pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between">
                <button
                  type="button"
                  disabled={step === 1}
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                  className="px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-95"
                >
                  {step === 8 ? 'Register & Issue Claim ID' : 'Save & Next Step'}
                </button>
              </div>
            )}
          </div>

          {/* Right: Live Family Floater Balance Card */}
          <aside className="lg:col-span-4 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
                Family Floater Balance
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm whitespace-nowrap">
                Atomic Lock
              </span>
            </div>
            <div className="p-gutter-md rounded-md bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container">
              <div className="font-body text-body-sm">Available Sum Insured</div>
              <div className="font-headline text-headline-lg tabular-nums mt-1">
                {formatINR(matchedMember.availableFloater)}
              </div>
              <div className="font-body text-body-sm mt-1 tabular-nums">
                Total SI: {formatINR(matchedMember.totalSumInsured)} • Held:{' '}
                {formatINR(matchedMember.totalSumInsured - matchedMember.availableFloater)}
              </div>
            </div>
            <div className="flex flex-col gap-2 font-body text-body-sm">
              {matchedMember.dependents.map((dep, i) => (
                <div
                  key={dep.id}
                  className={`flex justify-between py-1.5 ${
                    i < matchedMember.dependents.length - 1
                      ? 'border-b border-light-outline-variant dark:border-dark-outline-variant'
                      : ''
                  }`}
                >
                  <span>{dep.label}</span>
                  <span className="text-success font-label">{dep.status}</span>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </main>
    </AppShell>
  );
}
