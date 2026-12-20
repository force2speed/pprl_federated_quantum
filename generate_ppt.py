"""
Generates a professional academic-grade PowerPoint presentation for the
Integrated Federated PPRL + Post-Quantum Cryptography project.
"""

from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE

from pptx.oxml.ns import qn
import os

# ─── Color Palette ────────────────────────────────────────────────────
DARK_BG      = "0F1117"
DARKER_BG    = "0A0D12"
ACCENT_CYAN  = "00D4FF"
ACCENT_PURPLE= "A855F7"
ACCENT_GREEN = "22C55E"
ACCENT_AMBER = "F59E0B"
ACCENT_RED   = "EF4444"
WHITE        = "FFFFFF"
LIGHT_GRAY   = "A0AEC0"
MID_GRAY     = "4A5568"
CARD_BG      = "1A1F2E"
CARD_BORDER  = "2D3748"

def hex_to_rgb(hex_str):
    from pptx.dml.color import RGBColor
    return RGBColor(int(hex_str[:2], 16), int(hex_str[2:4], 16), int(hex_str[4:6], 16))

def set_slide_bg(slide, hex_color):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = hex_to_rgb(hex_color)

def add_rounded_rect(slide, left, top, width, height, fill_hex, border_hex=None, text="", font_size=10, font_color=WHITE, bold=False, alignment=PP_ALIGN.CENTER):
    shape = slide.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE, left, top, width, height
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = hex_to_rgb(fill_hex)
    if border_hex:
        shape.line.fill.solid()
        shape.line.fill.fore_color.rgb = hex_to_rgb(border_hex)
        shape.line.width = Pt(1)
    else:
        shape.line.fill.background()
    
    tf = shape.text_frame
    tf.word_wrap = True
    tf.auto_size = None
    if text:
        p = tf.paragraphs[0]
        p.text = text
        p.font.size = Pt(font_size)
        p.font.color.rgb = hex_to_rgb(font_color)
        p.font.bold = bold
        p.alignment = alignment
    return shape

def add_text_box(slide, left, top, width, height, text, font_size=14, font_color=WHITE, bold=False, alignment=PP_ALIGN.LEFT):
    txBox = slide.shapes.add_textbox(left, top, width, height)
    tf = txBox.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = text
    p.font.size = Pt(font_size)
    p.font.color.rgb = hex_to_rgb(font_color)
    p.font.bold = bold
    p.alignment = alignment
    return txBox

def add_bullet_text(slide, left, top, width, height, items, font_size=12, font_color=LIGHT_GRAY, bullet_color=ACCENT_CYAN):
    txBox = slide.shapes.add_textbox(left, top, width, height)
    tf = txBox.text_frame
    tf.word_wrap = True
    for i, item in enumerate(items):
        if i == 0:
            p = tf.paragraphs[0]
        else:
            p = tf.add_paragraph()
        p.space_after = Pt(4)
        
        # Bullet character
        run_bullet = p.add_run()
        run_bullet.text = "◆  "
        run_bullet.font.size = Pt(font_size - 2)
        run_bullet.font.color.rgb = hex_to_rgb(bullet_color)
        
        run_text = p.add_run()
        run_text.text = item
        run_text.font.size = Pt(font_size)
        run_text.font.color.rgb = hex_to_rgb(font_color)
    return txBox

def add_arrow(slide, begin_x, begin_y, end_x, end_y, color_hex=ACCENT_CYAN, width=Pt(2)):
    connector = slide.shapes.add_connector(
        1,  # Straight connector
        begin_x, begin_y, end_x, end_y
    )
    connector.line.fill.solid()
    connector.line.fill.fore_color.rgb = hex_to_rgb(color_hex)
    connector.line.width = width
    # Add arrowhead
    connector.end_x = end_x
    connector.end_y = end_y
    return connector

def add_section_header(slide, title, subtitle=""):
    set_slide_bg(slide, DARK_BG)
    # Accent line at top
    line = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE,
        Inches(0), Inches(0), Inches(10), Inches(0.04)
    )
    line.fill.solid()
    line.fill.fore_color.rgb = hex_to_rgb(ACCENT_CYAN)
    line.line.fill.background()
    
    add_text_box(slide, Inches(0.5), Inches(0.3), Inches(9), Inches(0.5),
                 title, font_size=28, font_color=WHITE, bold=True)
    if subtitle:
        add_text_box(slide, Inches(0.5), Inches(0.8), Inches(9), Inches(0.4),
                     subtitle, font_size=13, font_color=LIGHT_GRAY)

# ═══════════════════════════════════════════════════════════════════════
#  BUILD THE PRESENTATION
# ═══════════════════════════════════════════════════════════════════════

prs = Presentation()
prs.slide_width = Inches(10)
prs.slide_height = Inches(5.625)

# ─────────────────────────────────────────────────────────────────────
# SLIDE 1: TITLE SLIDE
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])  # blank layout
set_slide_bg(slide, DARKER_BG)

# Gradient accent bar top
bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(10), Inches(0.06))
bar.fill.solid()
bar.fill.fore_color.rgb = hex_to_rgb(ACCENT_CYAN)
bar.line.fill.background()

# Shield icon (approximation)
add_rounded_rect(slide, Inches(4.25), Inches(0.6), Inches(1.5), Inches(1.0),
                 "1E293B", ACCENT_CYAN, "🛡️", 36, ACCENT_CYAN, True)

# Title
add_text_box(slide, Inches(0.5), Inches(1.8), Inches(9), Inches(0.8),
             "Federated PPRL with Post-Quantum Cryptography",
             font_size=28, font_color=WHITE, bold=True, alignment=PP_ALIGN.CENTER)

# Subtitle
add_text_box(slide, Inches(1), Inches(2.6), Inches(8), Inches(0.6),
             "Securing Patient Record Linkage Against Quantum Threats",
             font_size=16, font_color=ACCENT_CYAN, bold=False, alignment=PP_ALIGN.CENTER)

# Tags
add_text_box(slide, Inches(1), Inches(3.3), Inches(8), Inches(0.4),
             "Privacy-Preserving Record Linkage  ·  Federated AI  ·  Post-Quantum Encryption  ·  Zero-Trust Architecture",
             font_size=9, font_color=MID_GRAY, alignment=PP_ALIGN.CENTER)

# Tech badges
badge_y = Inches(4.0)
badges = ["PyTorch", "FastAPI", "React + Vite", "Kyber-1024", "Dilithium", "AES-256-GCM"]
start_x = 1.5
for i, b in enumerate(badges):
    add_rounded_rect(slide, Inches(start_x + i * 1.22), badge_y, Inches(1.1), Inches(0.32),
                     CARD_BG, CARD_BORDER, b, 7, ACCENT_CYAN)

# Bottom bar
bar2 = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(5.0), Inches(10), Inches(0.04))
bar2.fill.solid()
bar2.fill.fore_color.rgb = hex_to_rgb(ACCENT_PURPLE)
bar2.line.fill.background()

add_text_box(slide, Inches(0.5), Inches(5.1), Inches(9), Inches(0.3),
             "NIST FIPS 203 & 204 Compliant  ·  End-to-End Encrypted  ·  Zero-Knowledge Matchmaker",
             font_size=8, font_color=MID_GRAY, alignment=PP_ALIGN.CENTER)


# ─────────────────────────────────────────────────────────────────────
# SLIDE 2: PROBLEM STATEMENT
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_section_header(slide, "Problem Statement", "Why This System Exists")

# Problem cards
problems = [
    ("🏥", "Patient Record Fragmentation",
     "Patient data is siloed across hospitals.\nNo cross-institution matching exists\nwithout exposing raw PII."),
    ("🔓", "Classical Crypto is Vulnerable",
     "Shor's algorithm breaks RSA & ECC.\n'Harvest-now, decrypt-later' attacks\nthreaten medical records with long lifespans."),
    ("🤖", "Exact-Match Linkage Fails",
     "Typos, missing fields, and format\ninconsistencies cause 0% recall\nwith traditional hash-based methods."),
]

for i, (icon, title, desc) in enumerate(problems):
    x = Inches(0.5 + i * 3.15)
    y = Inches(1.5)
    
    add_rounded_rect(slide, x, y, Inches(2.9), Inches(3.5), CARD_BG, CARD_BORDER)
    add_text_box(slide, x + Inches(0.3), y + Inches(0.15), Inches(2.3), Inches(0.5),
                 icon, 28, WHITE, alignment=PP_ALIGN.CENTER)
    add_text_box(slide, x + Inches(0.2), y + Inches(0.7), Inches(2.5), Inches(0.5),
                 title, 13, ACCENT_CYAN, True, PP_ALIGN.CENTER)
    add_text_box(slide, x + Inches(0.2), y + Inches(1.3), Inches(2.5), Inches(2.0),
                 desc, 10, LIGHT_GRAY, alignment=PP_ALIGN.CENTER)


# ─────────────────────────────────────────────────────────────────────
# SLIDE 3: PROPOSED SOLUTION
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_section_header(slide, "Proposed Solution", "An Integrated Two-Pillar Architecture")

# Pillar 1
add_rounded_rect(slide, Inches(0.5), Inches(1.5), Inches(4.3), Inches(3.5),
                 CARD_BG, ACCENT_CYAN)
add_text_box(slide, Inches(0.7), Inches(1.6), Inches(3.9), Inches(0.5),
             "Pillar 1 — Federated AI PPRL", 16, ACCENT_CYAN, True, PP_ALIGN.CENTER)
add_bullet_text(slide, Inches(0.8), Inches(2.2), Inches(3.8), Inches(2.5), [
    "Federated Stacked Denoising Autoencoder (F-SDAE)",
    "FedAvg training — raw data never leaves the edge",
    "TF-IDF character n-gram vectorization (400 features)",
    "16-D hyperspherical semantic embeddings",
    "Cosine similarity comparison with 0.95 threshold",
    "Resilient to typos, missing fields, and format noise",
], font_size=9.5, bullet_color=ACCENT_CYAN)

# Pillar 2
add_rounded_rect(slide, Inches(5.2), Inches(1.5), Inches(4.3), Inches(3.5),
                 CARD_BG, ACCENT_PURPLE)
add_text_box(slide, Inches(5.4), Inches(1.6), Inches(3.9), Inches(0.5),
             "Pillar 2 — Post-Quantum Security", 16, ACCENT_PURPLE, True, PP_ALIGN.CENTER)
add_bullet_text(slide, Inches(5.5), Inches(2.2), Inches(3.8), Inches(2.5), [
    "Hybrid Key Exchange: X25519 + ML-KEM-1024 (Kyber)",
    "Dual Signatures: Ed25519 + ML-DSA-87 (Dilithium)",
    "AES-256-GCM authenticated encryption",
    "HKDF-SHA256 key derivation",
    "Real NIST FIPS 203 & 204 implementations",
    "PQC Medical Vault for long-term archival",
], font_size=9.5, bullet_color=ACCENT_PURPLE)


# ─────────────────────────────────────────────────────────────────────
# SLIDE 4: SYSTEM ARCHITECTURE (Full Page Diagram)
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_section_header(slide, "System Architecture", "Zero-Trust Federated Star Topology")

# ── Frontend (React)
add_rounded_rect(slide, Inches(0.3), Inches(1.3), Inches(2.2), Inches(1.0),
                 "1E3A5F", ACCENT_CYAN, "🖥️  React Frontend\n(Vite + TypeScript)", 9, WHITE, True)

# Arrow: Frontend → Matchmaker
add_text_box(slide, Inches(2.5), Inches(1.55), Inches(0.5), Inches(0.3), "→", 18, ACCENT_CYAN, True, PP_ALIGN.CENTER)

# ── Matchmaker (Cloud Aggregator)
add_rounded_rect(slide, Inches(3.0), Inches(1.15), Inches(3.8), Inches(1.3),
                 "2D1B4E", ACCENT_PURPLE, "", 9, WHITE, True)
add_text_box(slide, Inches(3.1), Inches(1.2), Inches(3.6), Inches(0.4),
             "☁️  Cloud Aggregator / Matchmaker", 11, ACCENT_PURPLE, True, PP_ALIGN.CENTER)
add_text_box(slide, Inches(3.1), Inches(1.6), Inches(3.6), Inches(0.7),
             "Stateless Broadcast Proxy (Port 8000)\nRoutes CBF queries → N edge nodes concurrently\nZero-knowledge: never stores raw patient data",
             font_size=8, font_color=LIGHT_GRAY, alignment=PP_ALIGN.CENTER)

# Arrow: Matchmaker → PQC Server
add_text_box(slide, Inches(6.9), Inches(1.55), Inches(0.5), Inches(0.3), "→", 18, ACCENT_PURPLE, True, PP_ALIGN.CENTER)

# ── PQC Relay Server
add_rounded_rect(slide, Inches(7.4), Inches(1.3), Inches(2.2), Inches(1.0),
                 "1B3D1B", ACCENT_GREEN, "🔐  PQC Relay Server\n(Express.js · Port 5000)", 9, WHITE, True)

# ── Hospital Edge Nodes (Bottom Row)
hospital_nodes_info = [
    ("🏥 Hospital Alpha", "Port 8001", ACCENT_CYAN, "185F5F"),
    ("🏥 Hospital Beta",  "Port 8002", ACCENT_PURPLE, "3D1B5F"),
    ("🏥 Hospital Gamma", "Port 8003", ACCENT_AMBER, "5F4B1B"),
]

for i, (name, port, color, bg) in enumerate(hospital_nodes_info):
    x = Inches(0.5 + i * 3.2)
    y = Inches(3.5)
    
    add_rounded_rect(slide, x, y, Inches(2.8), Inches(1.5), bg, color)
    add_text_box(slide, x + Inches(0.1), y + Inches(0.1), Inches(2.6), Inches(0.35),
                 name, 11, color, True, PP_ALIGN.CENTER)
    add_text_box(slide, x + Inches(0.1), y + Inches(0.45), Inches(2.6), Inches(0.9),
                 f"{port} · FastAPI Edge Node\n/tokenize → AI Embedding (16-D)\n/evaluate-query → Local Cosine Match\nPre-trained F-SDAE + TF-IDF Vectorizer",
                 font_size=7.5, font_color=LIGHT_GRAY, alignment=PP_ALIGN.CENTER)

# Arrows from Matchmaker down to each hospital
for i in range(3):
    arrow_x = Inches(1.9 + i * 3.2)
    # vertical arrow (down)
    line = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE,
        arrow_x, Inches(2.5), Pt(2), Inches(0.9)
    )
    line.fill.solid()
    line.fill.fore_color.rgb = hex_to_rgb(ACCENT_CYAN)
    line.line.fill.background()
    
    # Arrowhead (triangle)
    tri = slide.shapes.add_shape(
        MSO_SHAPE.ISOSCELES_TRIANGLE,
        arrow_x - Pt(6), Inches(3.35), Pt(15), Pt(12)
    )
    tri.fill.solid()
    tri.fill.fore_color.rgb = hex_to_rgb(ACCENT_CYAN)
    tri.line.fill.background()


# ─────────────────────────────────────────────────────────────────────
# SLIDE 5: FEDERATED LEARNING PIPELINE
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_section_header(slide, "Federated Learning Pipeline", "F-SDAE Training with FedAvg Protocol")

# Pipeline stages
stages = [
    ("1", "Raw PII\nData", "Each hospital has\nprivate patient records\n(name, DOB, ZIP, etc.)", ACCENT_CYAN),
    ("2", "TF-IDF\nVectorization", "Character n-gram\n(2,3)-grams\n→ 400-D sparse vector", ACCENT_GREEN),
    ("3", "Stacked DAE\nEncoder", "400 → 128 → 16\nLeakyReLU + L2-Norm\nHyperspherical projection", ACCENT_PURPLE),
    ("4", "Local\nTraining", "Corruption (25% dropout)\nMSE + Spread Loss\n10 epochs per round", ACCENT_AMBER),
    ("5", "FedAvg\nAggregation", "Central hub averages\nweights from N hospitals\nData never moves", ACCENT_RED),
]

for i, (num, title, desc, color) in enumerate(stages):
    x = Inches(0.3 + i * 1.9)
    y = Inches(1.5)
    
    # Number badge
    add_rounded_rect(slide, x + Inches(0.65), y - Inches(0.15), Inches(0.4), Inches(0.35),
                     color, None, num, 14, DARKER_BG, True)
    
    add_rounded_rect(slide, x, y + Inches(0.25), Inches(1.7), Inches(1.2),
                     CARD_BG, color)
    add_text_box(slide, x + Inches(0.05), y + Inches(0.3), Inches(1.6), Inches(0.45),
                 title, 10, color, True, PP_ALIGN.CENTER)
    add_text_box(slide, x + Inches(0.05), y + Inches(0.75), Inches(1.6), Inches(0.7),
                 desc, 7.5, LIGHT_GRAY, alignment=PP_ALIGN.CENTER)
    
    # Arrow between stages
    if i < len(stages) - 1:
        add_text_box(slide, x + Inches(1.7), y + Inches(0.55), Inches(0.25), Inches(0.3),
                     "→", 16, MID_GRAY, True, PP_ALIGN.CENTER)

# Model specs card
add_rounded_rect(slide, Inches(0.5), Inches(3.3), Inches(9.0), Inches(1.8),
                 CARD_BG, CARD_BORDER)
add_text_box(slide, Inches(0.7), Inches(3.4), Inches(8.6), Inches(0.3),
             "Neural Network Architecture — PatientEncoder", 12, WHITE, True)

# Architecture details in 3 columns
cols = [
    "Encoder:\n• Linear(400, 128)\n• LeakyReLU(0.1)\n• Linear(128, 16)\n• L2 Normalize",
    "Decoder:\n• Linear(16, 128)\n• LeakyReLU(0.1)\n• Linear(128, 400)\n• Sigmoid",
    "Training Config:\n• Optimizer: Adam (lr=0.001)\n• Loss: MSE + 0.05 × Spread\n• Batch Size: 32\n• FL Rounds: 3 × 10 epochs",
]
for i, col in enumerate(cols):
    add_text_box(slide, Inches(0.7 + i * 3.0), Inches(3.75), Inches(2.8), Inches(1.2),
                 col, 8, LIGHT_GRAY)


# ─────────────────────────────────────────────────────────────────────
# SLIDE 6: POST-QUANTUM CRYPTOGRAPHY STACK
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_section_header(slide, "Post-Quantum Cryptography Stack", "NIST FIPS 203 & 204 Implementation")

# Layer diagram
layers = [
    ("Layer 1: Key Exchange", "X25519 (Classical ECDH)  +  ML-KEM-1024 (Kyber)", 
     "Hybrid KEM — Combined via HKDF-SHA256 → 256-bit session key", ACCENT_CYAN),
    ("Layer 2: Authenticated Encryption", "AES-256-GCM (NIST FIPS 197)", 
     "96-bit nonce · 128-bit auth tag · Counter-based replay protection", ACCENT_GREEN),
    ("Layer 3: Digital Signatures", "Ed25519 (64B) + ML-DSA-87 / Dilithium (4627B)", 
     "Dual signatures — If one algorithm fails, the other still authenticates", ACCENT_PURPLE),
    ("Layer 4: Archival", "PQC Medical Vault (.pqcvault)", 
     "Hybrid encrypt + dual sign → exported as portable JSON archive", ACCENT_AMBER),
]

for i, (title, algo, desc, color) in enumerate(layers):
    y = Inches(1.3 + i * 1.0)
    
    add_rounded_rect(slide, Inches(0.5), y, Inches(9.0), Inches(0.85),
                     CARD_BG, color)
    add_text_box(slide, Inches(0.7), y + Inches(0.05), Inches(2.5), Inches(0.3),
                 title, 10, color, True)
    add_text_box(slide, Inches(3.3), y + Inches(0.05), Inches(6.0), Inches(0.3),
                 algo, 10, WHITE, True)
    add_text_box(slide, Inches(3.3), y + Inches(0.38), Inches(6.0), Inches(0.4),
                 desc, 8, LIGHT_GRAY)


# ─────────────────────────────────────────────────────────────────────
# SLIDE 7: MATCHING PIPELINE (Data Flow)
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_section_header(slide, "Patient Discovery Pipeline", "End-to-End Data Flow for Federated Record Linkage")

steps = [
    ("1. Load Data", "User inputs patient\nJSON at Hospital Alpha", ACCENT_CYAN),
    ("2. Tokenize", "Edge node applies\nTF-IDF + F-SDAE\n→ 16-D embedding", ACCENT_GREEN),
    ("3. Broadcast", "Matchmaker routes\nCBF vectors to N\ntarget edge nodes", ACCENT_PURPLE),
    ("4. Evaluate", "Each target computes\ncosine similarity\nagainst local records", ACCENT_AMBER),
    ("5. Aggregate", "Matchmaker collects\nresults from all nodes\n→ Sorted by score", ACCENT_RED),
]

for i, (title, desc, color) in enumerate(steps):
    x = Inches(0.3 + i * 1.92)
    y = Inches(1.5)
    
    add_rounded_rect(slide, x, y, Inches(1.72), Inches(1.8),
                     CARD_BG, color)
    add_text_box(slide, x + Inches(0.05), y + Inches(0.1), Inches(1.62), Inches(0.35),
                 title, 11, color, True, PP_ALIGN.CENTER)
    add_text_box(slide, x + Inches(0.05), y + Inches(0.5), Inches(1.62), Inches(1.1),
                 desc, 9, LIGHT_GRAY, alignment=PP_ALIGN.CENTER)
    
    if i < len(steps) - 1:
        add_text_box(slide, x + Inches(1.72), y + Inches(0.65), Inches(0.2), Inches(0.3),
                     "→", 16, MID_GRAY, True, PP_ALIGN.CENTER)

# Security note
add_rounded_rect(slide, Inches(0.5), Inches(3.7), Inches(9.0), Inches(1.3),
                 CARD_BG, ACCENT_GREEN)
add_text_box(slide, Inches(0.7), Inches(3.8), Inches(8.6), Inches(0.3),
             "🔒  Zero-Trust Guarantees Throughout the Pipeline", 12, ACCENT_GREEN, True)
add_bullet_text(slide, Inches(0.7), Inches(4.15), Inches(8.6), Inches(0.7), [
    "Raw PII never leaves the edge node — only 16-D semantic embeddings are transmitted",
    "Matchmaker is stateless — never stores, logs, or inspects patient records",
    "Embeddings are irreversible — the autoencoder is a one-way transformation",
], font_size=9, bullet_color=ACCENT_GREEN)


# ─────────────────────────────────────────────────────────────────────
# SLIDE 8: ATTACK SIMULATION RESULTS
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_section_header(slide, "Security Validation", "Live Attack Simulation Results — 100% Defense Rate")

attacks = [
    ("Replay Attack", "Replayed encrypted message with\nsame counter value",
     "Monotonic counter rejects\nduplicate messages", "BLOCKED", ACCENT_RED),
    ("Message Tampering", "Flipped bits in AES-256-GCM\nciphertext (byte[0] XOR 0xFF)",
     "GCM auth tag mismatch +\nEd25519 signature invalid", "BLOCKED", ACCENT_AMBER),
    ("Impersonation", "Forged message with fake\nEd25519 private key",
     "Signature verification fails\nagainst registered public key", "BLOCKED", ACCENT_PURPLE),
    ("Man-in-the-Middle", "Intercepted payload, attempted\ndecryption with random keys",
     "AES-256-GCM decryption fails\n2²⁵⁶ key space is infeasible", "BLOCKED", ACCENT_CYAN),
]

for i, (name, attack_desc, defense, status, color) in enumerate(attacks):
    x = Inches(0.3 + (i % 2) * 4.9)
    y = Inches(1.3 + (i // 2) * 2.0)
    
    add_rounded_rect(slide, x, y, Inches(4.6), Inches(1.75), CARD_BG, color)
    add_text_box(slide, x + Inches(0.15), y + Inches(0.05), Inches(3.4), Inches(0.3),
                 name, 12, color, True)
    
    # Status badge
    add_rounded_rect(slide, x + Inches(3.4), y + Inches(0.08), Inches(1.0), Inches(0.25),
                     ACCENT_GREEN, None, status, 8, DARKER_BG, True)
    
    add_text_box(slide, x + Inches(0.15), y + Inches(0.4), Inches(2.1), Inches(0.6),
                 "Attack: " + attack_desc, 7.5, ACCENT_RED)
    add_text_box(slide, x + Inches(2.3), y + Inches(0.4), Inches(2.1), Inches(0.6),
                 "Defense: " + defense, 7.5, ACCENT_GREEN)


# ─────────────────────────────────────────────────────────────────────
# SLIDE 9: EVALUATION METRICS
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_section_header(slide, "F-SDAE Evaluation Metrics", "Tested on 5,000 Records · 25 Million Pairwise Comparisons")

# Metrics table
add_rounded_rect(slide, Inches(0.5), Inches(1.3), Inches(5.5), Inches(3.8), CARD_BG, CARD_BORDER)
add_text_box(slide, Inches(0.7), Inches(1.4), Inches(5.1), Inches(0.3),
             "Performance at Optimal Threshold (0.95)", 12, WHITE, True)

# Table headers
headers = ["Metric", "F-SDAE", "Baseline"]
header_x = [0.8, 3.0, 4.5]
for i, h in enumerate(headers):
    add_text_box(slide, Inches(header_x[i]), Inches(1.8), Inches(1.3), Inches(0.25),
                 h, 9, ACCENT_CYAN, True)

# Separator
sep = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.8), Inches(2.05), Inches(4.9), Pt(1))
sep.fill.solid()
sep.fill.fore_color.rgb = hex_to_rgb(CARD_BORDER)
sep.line.fill.background()

# Table rows
metrics_data = [
    ("Recall (Sensitivity)", "18.62%", "0.00%"),
    ("Precision (Accuracy)", "40.27%", "0.00%"),
    ("F1-Score", "25.46%", "0.00%"),
    ("False Positive Rate", "0.0011", "0.00"),
    ("Inference Latency", "~50ms", "N/A"),
    ("Total Combinations", "25,000,000", "25,000,000"),
]
for i, (metric, fsdae, baseline) in enumerate(metrics_data):
    row_y = Inches(2.15 + i * 0.35)
    add_text_box(slide, Inches(0.8), row_y, Inches(2.0), Inches(0.3), metric, 9, LIGHT_GRAY)
    add_text_box(slide, Inches(3.0), row_y, Inches(1.3), Inches(0.3), fsdae, 9, ACCENT_GREEN, True)
    add_text_box(slide, Inches(4.5), row_y, Inches(1.3), Inches(0.3), baseline, 9, ACCENT_RED, True)

# Threshold sweep card
add_rounded_rect(slide, Inches(6.3), Inches(1.3), Inches(3.3), Inches(3.8), CARD_BG, CARD_BORDER)
add_text_box(slide, Inches(6.5), Inches(1.4), Inches(2.9), Inches(0.3),
             "Threshold Sweep Results", 12, WHITE, True)

thresholds = [
    ("0.80", "65.2%", "1.2%"),
    ("0.85", "55.5%", "2.7%"),
    ("0.90", "40.5%", "8.3%"),
    ("0.95 ★", "18.6%", "40.3%"),
    ("0.97", "8.3%", "74.6%"),
    ("0.98", "3.8%", "88.4%"),
    ("0.99", "0.6%", "96.9%"),
]

# Mini headers
for i, h in enumerate(["Threshold", "Recall", "Precision"]):
    add_text_box(slide, Inches(6.5 + i * 1.0), Inches(1.75), Inches(0.9), Inches(0.25),
                 h, 8, ACCENT_CYAN, True)

for i, (thresh, recall, prec) in enumerate(thresholds):
    row_y = Inches(2.05 + i * 0.33)
    color = ACCENT_AMBER if "★" in thresh else LIGHT_GRAY
    add_text_box(slide, Inches(6.5), row_y, Inches(0.9), Inches(0.25), thresh, 8, color, "★" in thresh)
    add_text_box(slide, Inches(7.5), row_y, Inches(0.9), Inches(0.25), recall, 8, LIGHT_GRAY)
    add_text_box(slide, Inches(8.5), row_y, Inches(0.9), Inches(0.25), prec, 8, LIGHT_GRAY)


# ─────────────────────────────────────────────────────────────────────
# SLIDE 10: TECHNOLOGY STACK
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_section_header(slide, "Technology Stack", "Full-Stack Implementation Details")

categories = [
    ("Backend (Python)", [
        "FastAPI — High-performance async REST API",
        "PyTorch — Neural network training & inference",
        "scikit-learn — TF-IDF vectorizer (n-gram features)",
        "Pydantic — Strict request/response validation",
        "uvicorn — ASGI server for edge nodes",
    ], ACCENT_CYAN),
    ("Frontend (TypeScript)", [
        "React 18 + Vite — Lightning-fast SPA",
        "Framer Motion — Smooth micro-animations",
        "ShadCN/UI — Glassmorphism component library",
        "@noble/curves — Real Ed25519 & X25519 crypto",
        "@noble/post-quantum — ML-KEM & ML-DSA",
    ], ACCENT_PURPLE),
    ("Infrastructure", [
        "Star topology — N hospital edge nodes",
        "Stateless matchmaker proxy on port 8000",
        "Express.js relay server for PQC messaging",
        "Concurrent broadcast via ThreadPoolExecutor",
        "In-memory stores — zero database dependency",
    ], ACCENT_GREEN),
]

for i, (title, items, color) in enumerate(categories):
    x = Inches(0.3 + i * 3.2)
    y = Inches(1.3)
    
    add_rounded_rect(slide, x, y, Inches(3.0), Inches(3.8), CARD_BG, color)
    add_text_box(slide, x + Inches(0.15), y + Inches(0.1), Inches(2.7), Inches(0.35),
                 title, 13, color, True, PP_ALIGN.CENTER)
    
    add_bullet_text(slide, x + Inches(0.15), y + Inches(0.55), Inches(2.7), Inches(3.0),
                    items, font_size=8.5, bullet_color=color)


# ─────────────────────────────────────────────────────────────────────
# SLIDE 11: KEY EXCHANGE PROTOCOL
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_section_header(slide, "Hybrid Key Exchange Protocol", "X25519 ECDH + ML-KEM-1024 (Kyber) → HKDF-SHA256 → AES-256-GCM")

kex_steps = [
    ("Step 1", "X25519 ECDH", "Classical shared secret\ncomputed (32 bytes)", ACCENT_CYAN),
    ("Step 2", "ML-KEM KeyGen", "Kyber-1024 keypair\npk: 1568B, sk: 3168B", ACCENT_GREEN),
    ("Step 3", "Encapsulate", "Kyber ciphertext\n→ 1568B encapsulated", ACCENT_PURPLE),
    ("Step 4", "HKDF Combine", "Hybrid session key\nderived (32 bytes)", ACCENT_AMBER),
]

for i, (step, title, desc, color) in enumerate(kex_steps):
    x = Inches(0.5 + i * 2.3)
    y = Inches(1.5)
    
    add_rounded_rect(slide, x, y, Inches(2.0), Inches(1.5), CARD_BG, color)
    add_text_box(slide, x + Inches(0.1), y + Inches(0.05), Inches(1.8), Inches(0.2),
                 step, 8, MID_GRAY, alignment=PP_ALIGN.CENTER)
    add_text_box(slide, x + Inches(0.1), y + Inches(0.3), Inches(1.8), Inches(0.3),
                 title, 12, color, True, PP_ALIGN.CENTER)
    add_text_box(slide, x + Inches(0.1), y + Inches(0.7), Inches(1.8), Inches(0.6),
                 desc, 9, LIGHT_GRAY, alignment=PP_ALIGN.CENTER)
    
    if i < len(kex_steps) - 1:
        add_text_box(slide, x + Inches(2.0), y + Inches(0.55), Inches(0.3), Inches(0.3),
                     "→", 18, MID_GRAY, True, PP_ALIGN.CENTER)

# Dual signing
add_rounded_rect(slide, Inches(0.5), Inches(3.3), Inches(9.0), Inches(1.8), CARD_BG, CARD_BORDER)
add_text_box(slide, Inches(0.7), Inches(3.4), Inches(8.6), Inches(0.3),
             "Message Signing Protocol (Dual Signatures)", 12, WHITE, True)

# Two sig columns
sig_data = [
    ("Ed25519 (Classical)", "64 bytes · 128-bit security\nEdwards-curve over Curve25519\nNon-repudiation guarantee", ACCENT_CYAN),
    ("ML-DSA-87 / Dilithium (PQC)", "4,627 bytes · NIST Level 5\nLattice-based digital signature\nQuantum-resistant authentication", ACCENT_PURPLE),
]
for i, (title, desc, color) in enumerate(sig_data):
    x = Inches(0.7 + i * 4.5)
    add_rounded_rect(slide, x, Inches(3.8), Inches(4.0), Inches(1.1), "0F1825", color)
    add_text_box(slide, x + Inches(0.15), Inches(3.85), Inches(3.7), Inches(0.25),
                 title, 10, color, True)
    add_text_box(slide, x + Inches(0.15), Inches(4.15), Inches(3.7), Inches(0.7),
                 desc, 8.5, LIGHT_GRAY)


# ─────────────────────────────────────────────────────────────────────
# SLIDE 12: FRONTEND FEATURES
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_section_header(slide, "Frontend Application", "React Dashboard — 8 Feature Modules")

pages = [
    ("🏠", "Landing Page", "Algorithm comparison\ntable & key size charts"),
    ("📋", "Registration", "Real key generation:\nX25519, Ed25519,\nKyber, Dilithium"),
    ("💬", "PQ Chat", "E2E encrypted messaging\nwith crypto inspector"),
    ("⚔️", "Attack Sim", "Live replay, tamper,\nMITM, impersonation"),
    ("🔍", "Discovery", "Federated PPRL across\nN hospital edge nodes"),
    ("🔐", "PQC Vault", "Archive & restore with\nhybrid PQC pipeline"),
    ("🔑", "Key Manager", "View, export, rotate\ncryptographic keys"),
    ("📊", "Dashboard", "Stats, session count,\nattacks blocked"),
]

for i, (icon, name, desc) in enumerate(pages):
    x = Inches(0.3 + (i % 4) * 2.4)
    y = Inches(1.3 + (i // 4) * 2.05)
    
    add_rounded_rect(slide, x, y, Inches(2.2), Inches(1.8), CARD_BG, CARD_BORDER)
    add_text_box(slide, x + Inches(0.1), y + Inches(0.08), Inches(2.0), Inches(0.35),
                 icon + "  " + name, 11, ACCENT_CYAN, True, PP_ALIGN.CENTER)
    add_text_box(slide, x + Inches(0.1), y + Inches(0.5), Inches(2.0), Inches(1.2),
                 desc, 9, LIGHT_GRAY, alignment=PP_ALIGN.CENTER)


# ─────────────────────────────────────────────────────────────────────
# SLIDE 13: DATA GENERATION & CHAOS TESTING
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_section_header(slide, "Dataset Engineering", "Febrl4 Academic Dataset + Compound Chaos Generation")

# Clean dataset
add_rounded_rect(slide, Inches(0.5), Inches(1.3), Inches(4.3), Inches(3.8), CARD_BG, ACCENT_GREEN)
add_text_box(slide, Inches(0.7), Inches(1.4), Inches(3.9), Inches(0.3),
             "📄 Clean Baseline (5,000 records)", 12, ACCENT_GREEN, True)
add_text_box(slide, Inches(0.7), Inches(1.8), Inches(3.9), Inches(0.4),
             "Source: recordlinkage Febrl4 Academic Medical Dataset", 9, LIGHT_GRAY)
add_bullet_text(slide, Inches(0.7), Inches(2.2), Inches(3.9), Inches(2.5), [
    "6 PII fields: FIRST, LAST, BIRTHDATE, ZIP, PHONE, ADDRESS_1",
    "Two hospital partitions (A: 500, B: 500) for FL training",
    "Ground truth: diagonal (i == j) defines true matches",
    "Expanded with SSN and address columns for robustness testing",
], font_size=9, bullet_color=ACCENT_GREEN)

# Chaos dataset
add_rounded_rect(slide, Inches(5.2), Inches(1.3), Inches(4.3), Inches(3.8), CARD_BG, ACCENT_RED)
add_text_box(slide, Inches(5.4), Inches(1.4), Inches(3.9), Inches(0.3),
             "🌪️ Compound Chaos (5,000 records)", 12, ACCENT_RED, True)
add_text_box(slide, Inches(5.4), Inches(1.8), Inches(3.9), Inches(0.4),
             "1-3 random errors injected per record", 9, LIGHT_GRAY)
add_bullet_text(slide, Inches(5.4), Inches(2.2), Inches(3.9), Inches(2.5), [
    "Error 1: Missing ZIP or Phone (random deletion)",
    "Error 2: Truncated Last Name (drop last character)",
    "Error 3: Complete Address Omission",
    "Tests F-SDAE resilience to real-world data quality issues",
], font_size=9, bullet_color=ACCENT_RED)


# ─────────────────────────────────────────────────────────────────────
# SLIDE 14: FUTURE WORK
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
add_section_header(slide, "Future Work & Extensions", "Roadmap for Production Deployment")

future_items = [
    ("🌐", "Scale to N > 3 Nodes",
     "Test with 10+ hospital nodes in a WAN topology.\nIntroduce dynamic node registration and health monitoring."),
    ("🧠", "Enhanced F-SDAE Architecture",
     "Experiment with deeper encoders (400→256→64→16).\nAdd attention mechanisms for field-aware embeddings."),
    ("📈", "Threshold Auto-Tuning",
     "Implement Bayesian optimization for per-deployment\nthreshold calibration based on local data distributions."),
    ("🔑", "Full Post-Quantum TLS",
     "Integrate ML-KEM into TLS 1.3 handshake for\ntransport-layer quantum resistance between nodes."),
    ("🩺", "Real-World Clinical Trial",
     "Deploy with anonymized MIMIC-IV or eICU datasets.\nMeasure recall/precision on real-world clinical noise."),
    ("⚡", "GPU-Accelerated Inference",
     "Move cosine similarity to batched CUDA ops.\nTarget < 10ms latency for 100K-record matching."),
]

for i, (icon, title, desc) in enumerate(future_items):
    x = Inches(0.3 + (i % 3) * 3.2)
    y = Inches(1.3 + (i // 3) * 2.0)
    
    add_rounded_rect(slide, x, y, Inches(3.0), Inches(1.75), CARD_BG, CARD_BORDER)
    add_text_box(slide, x + Inches(0.15), y + Inches(0.05), Inches(2.7), Inches(0.35),
                 icon + "  " + title, 11, ACCENT_CYAN, True)
    add_text_box(slide, x + Inches(0.15), y + Inches(0.45), Inches(2.7), Inches(1.2),
                 desc, 8.5, LIGHT_GRAY)


# ─────────────────────────────────────────────────────────────────────
# SLIDE 15: CONCLUSION
# ─────────────────────────────────────────────────────────────────────
slide = prs.slides.add_slide(prs.slide_layouts[6])
set_slide_bg(slide, DARKER_BG)

# Top accent bar
bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(10), Inches(0.06))
bar.fill.solid()
bar.fill.fore_color.rgb = hex_to_rgb(ACCENT_PURPLE)
bar.line.fill.background()

add_text_box(slide, Inches(0.5), Inches(0.5), Inches(9), Inches(0.6),
             "Conclusion", 28, WHITE, True, PP_ALIGN.CENTER)

add_text_box(slide, Inches(1), Inches(1.1), Inches(8), Inches(0.5),
             "A fully integrated system bridging Federated AI with Post-Quantum Cryptography",
             font_size=13, font_color=ACCENT_CYAN, alignment=PP_ALIGN.CENTER)

# Summary points
summary_items = [
    ("✅", "Successfully implemented Federated PPRL using F-SDAE with FedAvg — achieving 25.46% F1-Score on compound-chaos data where baseline methods score 0%"),
    ("✅", "Built a real Post-Quantum cryptography stack using NIST-standardized Kyber-1024 and Dilithium (FIPS 203 & 204) with hybrid key exchange"),
    ("✅", "Demonstrated 100% defense rate against replay, tampering, impersonation, and MITM attacks in live attack simulations"),
    ("✅", "Deployed a zero-trust star topology where raw patient data never leaves the hospital edge — only irreversible 16-D embeddings travel"),
    ("✅", "Created a full-stack web platform with 8 interactive modules demonstrating the complete privacy-preserving healthcare workflow"),
]

for i, (icon, text) in enumerate(summary_items):
    y = Inches(1.75 + i * 0.65)
    add_rounded_rect(slide, Inches(0.5), y, Inches(9.0), Inches(0.55), CARD_BG, CARD_BORDER)
    add_text_box(slide, Inches(0.7), y + Inches(0.05), Inches(0.4), Inches(0.35),
                 icon, 14, ACCENT_GREEN, True)
    add_text_box(slide, Inches(1.1), y + Inches(0.08), Inches(8.2), Inches(0.4),
                 text, 9.5, LIGHT_GRAY)

# Bottom
bar2 = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(5.0), Inches(10), Inches(0.04))
bar2.fill.solid()
bar2.fill.fore_color.rgb = hex_to_rgb(ACCENT_CYAN)
bar2.line.fill.background()

add_text_box(slide, Inches(0.5), Inches(5.1), Inches(9), Inches(0.3),
             "Thank You  ·  Questions?",
             font_size=14, font_color=WHITE, bold=True, alignment=PP_ALIGN.CENTER)


# ─────────────────────────────────────────────────────────────────────
# SAVE
# ─────────────────────────────────────────────────────────────────────
output_path = os.path.join(os.path.dirname(__file__), "PPRL_PQC_Presentation.pptx")
prs.save(output_path)
print(f"✅ Presentation saved to: {output_path}")
print(f"   Total slides: {len(prs.slides)}")
