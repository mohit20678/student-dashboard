"""CampusDesk on Streamlit Community Cloud.

Entry point for the Streamlit version. It uses the committed demo-data.json so a
fresh cloud deployment opens with a usable campus instead of an empty dashboard.
Edits live in the visitor's session only — nothing is written back to GitHub.
"""
import json
from pathlib import Path

import streamlit as st

from streamlit_portals import admin_portal, student_portal, teacher_portal
from streamlit_style import page_setup

BASE = Path(__file__).resolve().parent
DEMO_DB = BASE / "demo-data.json"
DEMO_ADMIN_PASSWORD = "admin123"  # demo only; change for a real deployment

page_setup("CampusDesk · Attendance and marks")


def load_demo_data():
    with open(DEMO_DB, encoding="utf-8") as f:
        data = json.load(f)
    for user in data["users"]:
        user["_password"] = DEMO_ADMIN_PASSWORD if user["role"] == "admin" else user["username"]
    data.setdefault("reset_requests", [])
    return data


if "cd_data" not in st.session_state:
    st.session_state.cd_data = load_demo_data()
if "cd_user" not in st.session_state:
    st.session_state.cd_user = None


def login_screen():
    st.markdown('<div class="cd-login">', unsafe_allow_html=True)
    st.markdown("### 🎓")
    st.markdown("# CampusDesk")
    st.markdown('<p class="tag">Every class counted. Every mark in view.</p>',
                unsafe_allow_html=True)

    with st.form("streamlit_login", clear_on_submit=False):
        role = st.radio("Account type", ["Student", "Teacher", "Admin"], horizontal=True)
        username = st.text_input("Username / roll number", placeholder="e.g. 22CS001")
        password = st.text_input("Password", type="password")
        if st.form_submit_button("Sign in", type="primary", use_container_width=True):
            wanted = role.lower()
            user = next((u for u in st.session_state.cd_data["users"]
                         if u["username"].lower() == username.strip().lower()
                         and u["role"] == wanted), None)
            if user and password == user.get("_password"):
                st.session_state.cd_user = user
                st.rerun()
            else:
                st.error("Wrong username, password or account type.")

    st.caption("Demo accounts: student `22CS001` / `22CS001` · teacher `ravi` / `ravi` · "
               "admin `admin` / `admin123`")
    st.markdown("</div>", unsafe_allow_html=True)


if not st.session_state.cd_user:
    login_screen()
    st.stop()

user = st.session_state.cd_user
with st.sidebar:
    st.markdown('<div class="cd-brand"><span class="cd-mark">🎓</span>'
                '<b>CampusDesk</b></div>', unsafe_allow_html=True)
    st.caption("Attendance & marks · Streamlit demo")
    st.divider()
    st.write(f"**{user['name']}**")
    st.caption(f"{user['role'].title()} · {user['username']}")
    st.divider()
    if st.button("Sign out", use_container_width=True):
        st.session_state.cd_user = None
        st.rerun()

if user["role"] == "student":
    student_portal(st.session_state.cd_data, user)
elif user["role"] == "teacher":
    teacher_portal(st.session_state.cd_data, user)
else:
    admin_portal(st.session_state.cd_data, user)
