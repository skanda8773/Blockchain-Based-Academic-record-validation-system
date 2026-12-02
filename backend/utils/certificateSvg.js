/**
 * Escape special XML characters so interpolated text never breaks SVG/XML parsing.
 * @param {string|number|null|undefined} value
 * @returns {string}
 */
function escapeXml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

/**
 * Generate an official XML-safe academic credential SVG document.
 */
function generateAcademicCertificateSvg({
    organizationName = 'UNIVERSITY INSTITUTE OF TECHNOLOGY',
    branchName = 'COMPUTER SCIENCE & ENGINEERING',
    credentialType = 'degree',
    studentName = 'Student',
    studentUsn = 'N/A',
    studentBatch = `${new Date().getFullYear()}`,
    title = 'Academic Credential',
    description = '',
    cgpa = '9.10',
    gradeClass = 'First Class with Distinction',
    issueDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    studentDid = ''
}) {
    const typeLabel = credentialType === 'transcript'
        ? 'OFFICIAL ACADEMIC TRANSCRIPT'
        : credentialType === 'provisional'
            ? 'PROVISIONAL DEGREE CERTIFICATE'
            : credentialType === 'extracurricular'
                ? 'CO-CURRICULAR ACHIEVEMENT AWARD'
                : 'OFFICIAL DEGREE CERTIFICATE';

    const safeOrg = escapeXml(String(organizationName).toUpperCase());
    const safeBranch = escapeXml(String(branchName).toUpperCase());
    const safeTypeLabel = escapeXml(typeLabel);
    const safeStudentName = escapeXml(studentName);
    const safeUsn = escapeXml(studentUsn);
    const safeBatch = escapeXml(studentBatch);
    const safeTitle = escapeXml(title);
    const safeDescription = escapeXml(description);
    const safeCgpa = escapeXml(cgpa);
    const safeGradeClass = escapeXml(gradeClass);
    const safeIssueDate = escapeXml(issueDate);
    const safeDid = escapeXml(studentDid);

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 650" width="100%" height="100%">
    <defs>
        <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" style="stop-color:#080b18;stop-opacity:1" />
            <stop offset="50%" style="stop-color:#0f172a;stop-opacity:1" />
            <stop offset="100%" style="stop-color:#020617;stop-opacity:1" />
        </linearGradient>
        <linearGradient id="goldBorder" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" style="stop-color:#fbbf24;stop-opacity:1" />
            <stop offset="50%" style="stop-color:#f59e0b;stop-opacity:1" />
            <stop offset="100%" style="stop-color:#d97706;stop-opacity:1" />
        </linearGradient>
        <linearGradient id="blueGlow" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" style="stop-color:#6366f1;stop-opacity:1" />
            <stop offset="100%" style="stop-color:#a855f7;stop-opacity:1" />
        </linearGradient>
    </defs>

    <!-- Outer Card Background -->
    <rect width="920" height="650" fill="url(#bgGrad)" rx="20"/>

    <!-- Dual Ornamental Security Borders -->
    <rect x="20" y="20" width="880" height="610" fill="none" stroke="url(#goldBorder)" stroke-width="3.5" rx="16"/>
    <rect x="30" y="30" width="860" height="590" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1.5" rx="12"/>
    <rect x="36" y="36" width="848" height="578" fill="none" stroke="rgba(245,158,11,0.2)" stroke-dasharray="6,4" stroke-width="1" rx="10"/>

    <!-- University &amp; Branch Crest Header -->
    <text x="460" y="85" font-family="'Georgia', serif" font-size="28" font-weight="bold" fill="#f8fafc" text-anchor="middle" letter-spacing="3">${safeOrg}</text>
    <text x="460" y="112" font-family="'Helvetica Neue', Arial, sans-serif" font-size="14" fill="#94a3b8" text-anchor="middle" letter-spacing="1.5">DEPARTMENT OF ${safeBranch} • NAAC A++ ACCREDITED</text>

    <line x1="260" y1="128" x2="660" y2="128" stroke="url(#goldBorder)" stroke-width="2"/>

    <!-- Credential Type Banner -->
    <rect x="310" y="142" width="300" height="28" fill="rgba(99,102,241,0.18)" rx="14" stroke="#6366f1" stroke-width="1"/>
    <text x="460" y="161" font-family="'Helvetica Neue', Arial, sans-serif" font-size="11" font-weight="bold" fill="#a5b4fc" text-anchor="middle" letter-spacing="2">${safeTypeLabel}</text>

    <!-- Conferred Text -->
    <text x="460" y="210" font-family="'Georgia', serif" font-size="14" font-style="italic" fill="#cbd5e1" text-anchor="middle">This is to officially certify on the Ethereum Blockchain that</text>

    <!-- Student Name -->
    <text x="460" y="258" font-family="'Georgia', serif" font-size="32" font-weight="bold" fill="url(#goldBorder)" text-anchor="middle">${safeStudentName}</text>

    <!-- USN &amp; Batch Banner -->
    <text x="460" y="290" font-family="'Helvetica Neue', Arial, sans-serif" font-size="13" font-weight="bold" fill="#94a3b8" text-anchor="middle">UNIVERSITY SEAT NO (USN): <tspan fill="#f8fafc">${safeUsn}</tspan>  •  BATCH: <tspan fill="#f8fafc">${safeBatch}</tspan></text>

    <!-- Degree Conferred Description -->
    <text x="460" y="325" font-family="'Georgia', serif" font-size="14" font-style="italic" fill="#cbd5e1" text-anchor="middle">has fulfilled all prescribed requirements and successfully completed</text>
    <text x="460" y="365" font-family="'Helvetica Neue', Arial, sans-serif" font-size="22" font-weight="bold" fill="#f8fafc" text-anchor="middle">${safeTitle}</text>
    ${safeDescription ? `<text x="460" y="398" font-family="'Helvetica Neue', Arial, sans-serif" font-size="13" fill="#94a3b8" text-anchor="middle">${safeDescription}</text>` : ''}

    <!-- Academic Honors &amp; CGPA Box -->
    <rect x="220" y="420" width="480" height="42" fill="rgba(15,23,42,0.8)" rx="8" stroke="rgba(255,255,255,0.1)" stroke-width="1"/>
    <text x="340" y="446" font-family="'Helvetica Neue', Arial, sans-serif" font-size="13" fill="#94a3b8" text-anchor="middle">CUMULATIVE CGPA: <tspan font-weight="bold" fill="#38bdf8">${safeCgpa}</tspan> / 10.0</text>
    <line x1="460" y1="428" x2="460" y2="454" stroke="rgba(255,255,255,0.15)" stroke-width="1"/>
    <text x="580" y="446" font-family="'Helvetica Neue', Arial, sans-serif" font-size="13" font-weight="bold" fill="#10b981" text-anchor="middle">${safeGradeClass}</text>

    <!-- Security &amp; Soulbound Badge -->
    <rect x="60" y="482" width="800" height="34" fill="rgba(16,185,129,0.08)" rx="8" stroke="rgba(16,185,129,0.3)" stroke-width="1"/>
    <text x="460" y="504" font-family="'Helvetica Neue', Arial, sans-serif" font-size="11" font-weight="bold" fill="#34d399" text-anchor="middle" letter-spacing="1">🔒 SOULBOUND ACADEMIC CREDENTIAL (ERC-5192) • ZERO-KNOWLEDGE PROOF READY (ZKBAR-V)</text>

    <!-- Signatures &amp; Verification Footer -->
    <line x1="80" y1="575" x2="260" y2="575" stroke="#475569" stroke-width="1"/>
    <text x="170" y="595" font-family="'Helvetica Neue', Arial, sans-serif" font-size="11" font-weight="bold" fill="#94a3b8" text-anchor="middle">HEAD OF DEPARTMENT</text>
    <text x="170" y="610" font-family="'Helvetica Neue', Arial, sans-serif" font-size="9" fill="#64748b" text-anchor="middle">Dean of Academic Affairs</text>

    <!-- Blockchain Official Seal -->
    <circle cx="460" cy="570" r="32" fill="rgba(245,158,11,0.12)" stroke="url(#goldBorder)" stroke-width="2"/>
    <text x="460" y="565" font-family="'Helvetica Neue', Arial, sans-serif" font-size="9" font-weight="bold" fill="#fbbf24" text-anchor="middle">ETHEREUM</text>
    <text x="460" y="577" font-family="'Helvetica Neue', Arial, sans-serif" font-size="8" font-weight="bold" fill="#fbbf24" text-anchor="middle">VERIFIED</text>
    <text x="460" y="588" font-family="'Helvetica Neue', Arial, sans-serif" font-size="7" fill="#94a3b8" text-anchor="middle">ON-CHAIN</text>

    <line x1="660" y1="575" x2="840" y2="575" stroke="#475569" stroke-width="1"/>
    <text x="750" y="595" font-family="'Helvetica Neue', Arial, sans-serif" font-size="11" font-weight="bold" fill="#94a3b8" text-anchor="middle">CONTROLLER OF EXAMS</text>
    <text x="750" y="610" font-family="'Helvetica Neue', Arial, sans-serif" font-size="9" fill="#64748b" text-anchor="middle">Conferred: ${safeIssueDate}</text>

    <!-- Student DID Watermark Strip -->
    <text x="50" y="636" font-family="'Courier New', monospace" font-size="9" fill="#475569">DID: ${safeDid}</text>
    <text x="870" y="636" font-family="'Courier New', monospace" font-size="9" fill="#475569" text-anchor="end">W3C VC COMPLIANT • IPFS CONTENT ANCHORED</text>
</svg>`;
}

module.exports = { escapeXml, generateAcademicCertificateSvg };
