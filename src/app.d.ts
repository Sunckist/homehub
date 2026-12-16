import type { HomeHubRuntime } from '$lib/server/runtime';

declare global {
  namespace App {
    interface Locals {
      hub: HomeHubRuntime;
    }
  }
}

export {};
