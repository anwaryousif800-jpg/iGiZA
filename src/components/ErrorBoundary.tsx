import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { GlassIcon } from './GlassIcon';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'حدث خطأ غير متوقع في المنظومة.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let friendlyMessage =
        'حدث خطأ غير متوقع أثناء تشغيل المنظومة. يُرجى إعادة التحميل والمحاولة مرة أخرى.';
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        const errText = String(parsed?.error ?? '').toLowerCase();
        if (errText.includes('permission') || errText.includes('denied')) {
          friendlyMessage =
            'تعذر الوصول إلى البيانات بسبب عدم توفر الصلاحية المناسبة. يُرجى تسجيل الدخول بحسابك المعتمد والمحاولة مجدداً.';
        } else if (errText.includes('offline') || errText.includes('network')) {
          friendlyMessage =
            'تعذر الاتصال بالخادم حالياً. يُرجى التحقق من اتصال الإنترنت ثم إعادة المحاولة.';
        } else if (parsed?.operationType) {
          friendlyMessage =
            'تعذر إتمام العملية على قاعدة البيانات حالياً. يُرجى المحاولة مجدداً بعد لحظات.';
        }
      } catch {
        // Never leak raw stack traces or internal runtime messages to end users
      }

      return (
        <div className="min-h-screen bg-[#F6F9F7] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#064E3B]/12 rounded-2xl p-8 text-center shadow-sm">
            <div className="flex justify-center mb-5">
              <GlassIcon variant="gold" size="lg">
                <AlertTriangle className="w-6 h-6" />
              </GlassIcon>
            </div>
            <h2 className="text-xl font-bold text-[#064E3B] mb-2">
              تنبيه من وحدة ضمان الجودة
            </h2>
            <p className="text-sm text-[#3F5950] leading-relaxed mb-6 break-words">
              {friendlyMessage}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#065F46] text-white text-sm font-semibold hover:bg-[#064E3B] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>إعادة تحميل المنظومة</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
