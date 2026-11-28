"""Shared look and small UI helpers for the Streamlit version of CampusDesk."""
import streamlit as st

CSS = """
<style>
  .block-container { padding-top: 1.6rem; padding-bottom: 3rem; max-width: 1180px; }
  [data-testid="stSidebar"] { border-right: 1px solid rgba(148,163,184,.18); }
  .cd-brand { display:flex; align-items:center; gap:10px; margin-bottom:4px; }
  .cd-mark { width:38px; height:38px; border-radius:12px; display:grid; place-items:center;
             background:linear-gradient(135deg,#818cf8,#22d3ee); color:#0b1020; font-size:20px; }
  .cd-card { background:var(--secondary-background-color); border:1px solid rgba(148,163,184,.2);
             border-radius:16px; padding:18px; margin-bottom:14px; }
  .cd-hero { padding:26px 0 12px; }
  .cd-hero h1 { font-size:30px; line-height:1.2; margin:0 0 6px; }
  .cd-hero p { color:var(--text-color); opacity:.72; margin:0; }
  .cd-sub { margin:20px 0 8px; font-size:15px; font-weight:700; letter-spacing:.02em; }
  .cd-pill { display:inline-block; padding:3px 10px; border-radius:99px; font-size:11px;
             font-weight:700; letter-spacing:.05em; }
  .cd-good { color:#34d399; background:rgba(16,185,129,.14); }
  .cd-warn { color:#fbbf24; background:rgba(245,158,11,.14); }
  .cd-bad { color:#f87171; background:rgba(239,68,68,.14); }
  .cd-note { font-size:12.5px; opacity:.7; }
  .cd-login { max-width:430px; margin:7vh auto; }
  .cd-login h1 { text-align:center; font-size:34px; margin:14px 0 2px; }
  .cd-login p.tag { text-align:center; opacity:.7; margin-bottom:26px; }
  div[data-testid="stMetric"] { background:var(--secondary-background-color);
             border:1px solid rgba(148,163,184,.18); border-radius:14px; padding:14px; }
</style>
"""


def page_setup(title="CampusDesk"):
    """Configure the page once and inject the shared CSS."""
    st.set_page_config(page_title=title, page_icon="🎓", layout="wide")
    st.markdown(CSS, unsafe_allow_html=True)


def hero(title, subtitle):
    st.markdown(f'<div class="cd-hero"><h1>{title}</h1><p>{subtitle}</p></div>',
                unsafe_allow_html=True)


def sub(title):
    st.markdown(f'<div class="cd-sub">{title}</div>', unsafe_allow_html=True)


def pill(text, status):
    cls = {"green": "cd-good", "yellow": "cd-warn", "red": "cd-bad"}.get(status, "cd-note")
    st.markdown(f'<span class="cd-pill {cls}">{text}</span>', unsafe_allow_html=True)


def status_label(status):
    return {"green": "On track", "yellow": "Borderline", "red": "Needs attention",
            "none": "No data"}.get(status, "No data")
