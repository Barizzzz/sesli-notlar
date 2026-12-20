import { motion } from 'framer-motion';

interface ToolbarProps {
  onExport: () => void;
  onImport: () => void;
}

export function Toolbar({ onExport, onImport }: ToolbarProps) {
  return (
    <motion.footer
      className="app-toolbar"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="toolbar-group">
        <motion.button
          className="toolbar-btn"
          onClick={onExport}
          whileTap={{ scale: 0.95 }}
          title="Notları dışa aktar (JSON)"
          aria-label="Notları dışa aktar"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <span>Dışa Aktar</span>
        </motion.button>

        <motion.button
          className="toolbar-btn"
          onClick={onImport}
          whileTap={{ scale: 0.95 }}
          title="Notları içe aktar (JSON)"
          aria-label="Notları içe aktar"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 8 12 3 17 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <span>İçe Aktar</span>
        </motion.button>
      </div>
    </motion.footer>
  );
}
