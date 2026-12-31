import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui';

export function NotFoundPage() {
  return (
    <>
      <EmptyState title="Page not found" text="This route is not part of the menu." icon="about" />
      <p style={{ textAlign: 'center' }}><Link to="/">Back to the overview</Link></p>
    </>
  );
}
