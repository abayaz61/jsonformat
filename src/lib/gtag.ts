export const GA_TRACKING_ID = "G-J43L67FJFY";

type GtagCommand = "config" | "event" | "set" | "js";

type GtagFn = (
  command: GtagCommand,
  target: string,
  params?: Record<string, unknown>
) => void;

declare global {
  interface Window {
    gtag?: GtagFn;
  }
}

export type TrackEventParams = {
  category?: string;
  label?: string;
  value?: number;
} & Record<string, unknown>;

// Log standard page views
export const pageview = (url: string) => {
  if (typeof window !== "undefined" && window.gtag) {
    window.gtag("config", GA_TRACKING_ID, {
      page_path: url,
    });
  }
};

// Log specific interaction events
export const trackEvent = (action: string, params?: TrackEventParams) => {
  if (typeof window !== "undefined" && window.gtag) {
    window.gtag("event", action, {
      event_category: params?.category,
      event_label: params?.label,
      value: params?.value,
      ...params,
    });
  }
};
