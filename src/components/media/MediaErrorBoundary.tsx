/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React from 'react';
import { MediaPlaceholder } from './MediaPlaceholder';

interface MediaErrorBoundaryProps {
  children: React.ReactNode;
  fallbackLabel?: string;
}

interface MediaErrorBoundaryState {
  hasError: boolean;
}

export class MediaErrorBoundary extends React.Component<MediaErrorBoundaryProps, MediaErrorBoundaryState> {
  constructor(props: MediaErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): MediaErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <MediaPlaceholder
          variant="image"
          label={this.props.fallbackLabel || 'Media unavailable'}
          className="w-full h-full"
        />
      );
    }
    return this.props.children;
  }
}
