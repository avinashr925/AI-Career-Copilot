"use client";

import Link from "next/link";
import { Sparkles, Github, Linkedin, Mail } from "lucide-react";

const FOOTER_LINKS = {
  Product: [
    { label: "Features", href: "#features" },
    { label: "How it Works", href: "#how-it-works" },
    { label: "Pricing", href: "#pricing" },
  ],
  Company: [
    { label: "FAQ", href: "#faq" },
    { label: "Contact", href: "#contact" },
  ],
  Account: [
    { label: "Log in", href: "/login" },
    { label: "Sign up", href: "/signup" },
  ],
};

export function Footer() {
  return (
    <footer className="border-t border-surface-border">
      <div className="max-w-6xl mx-auto px-6 py-16">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-8">
          <div className="col-span-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-white text-sm">
                Career Copilot
              </span>
            </div>
            <p className="mt-4 text-xs text-gray-500 max-w-xs leading-relaxed">
              AI-powered career intelligence for resumes, interviews, and job
              tracking — built to get you to the offer faster.
            </p>
            <div id="contact" className="mt-5 flex items-center gap-4">
              <a
                href="mailto:hello@careercopilot.ai"
                aria-label="Email"
                className="text-gray-500 hover:text-white transition-colors"
              >
                <Mail className="w-4 h-4" />
              </a>
              <a
                href="https://github.com"
                aria-label="GitHub"
                className="text-gray-500 hover:text-white transition-colors"
              >
                <Github className="w-4 h-4" />
              </a>
              <a
                href="https://linkedin.com"
                aria-label="LinkedIn"
                className="text-gray-500 hover:text-white transition-colors"
              >
                <Linkedin className="w-4 h-4" />
              </a>
            </div>
          </div>

          {Object.entries(FOOTER_LINKS).map(([section, links]) => (
            <div key={section}>
              <h4 className="text-white text-xs font-semibold mb-4">
                {section}
              </h4>
              <ul className="space-y-2.5">
                {links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-xs text-gray-500 hover:text-white transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 pt-8 border-t border-surface-border flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-[11px] text-gray-600">
            © {new Date().getFullYear()} Career Copilot. All rights reserved.
          </p>
          <div className="flex items-center gap-6">
            <span className="text-[11px] text-gray-600">Privacy Policy</span>
            <span className="text-[11px] text-gray-600">Terms of Service</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
