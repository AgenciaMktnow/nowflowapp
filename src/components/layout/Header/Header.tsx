import SearchBar from './SearchBar';
import UserActions from './UserActions';

interface HeaderProps {
    title: string;
    rightElement?: React.ReactNode;
    className?: string;
}

export default function Header({
    title,
    rightElement,
    className = ''
}: HeaderProps) {
    return (
        <header className={`nf-header ${className}`.trim()}>
            <div className="nf-header__title-wrap">
                <h2 className="nf-header__title">{title}</h2>
            </div>

            <div className="nf-header__center">
                <SearchBar />
            </div>

            <div className="nf-header__right">
                {rightElement && <div>{rightElement}</div>}
                <UserActions />
            </div>
        </header>
    );
}
