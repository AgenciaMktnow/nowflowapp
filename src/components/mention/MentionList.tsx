
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';


export default forwardRef((props: any, ref) => {
    const [selectedIndex, setSelectedIndex] = useState(0);


    const selectItem = (index: number) => {
        const item = props.items[index];

        if (item) {
            props.command({ id: item.id, label: item.full_name || item.email });
        }
    };

    const upHandler = () => {
        setSelectedIndex(((selectedIndex + props.items.length) - 1) % props.items.length);
    };

    const downHandler = () => {
        setSelectedIndex((selectedIndex + 1) % props.items.length);
    };

    const enterHandler = () => {
        selectItem(selectedIndex);
    };

    useEffect(() => {
        setSelectedIndex(0);
    }, [props.items]);

    useImperativeHandle(ref, () => ({
        onKeyDown: ({ event }: any) => {
            if (event.key === 'ArrowUp') {
                upHandler();
                return true;
            }

            if (event.key === 'ArrowDown') {
                downHandler();
                return true;
            }

            if (event.key === 'Enter') {
                enterHandler();
                return true;
            }

            return false;
        },
    }));

    return (
        <div className="nf-mention-list">
            {props.items.length ? (
                props.items.map((item: any, index: number) => (
                    <button
                        key={index}
                        className={`nf-mention-item ${index === selectedIndex ? 'nf-mention-item--selected' : ''}`}
                        onClick={() => selectItem(index)}
                    >
                        {item.avatar_url ? (
                            <img src={item.avatar_url} className="nf-mention-avatar" alt="" />
                        ) : (
                            <div className="nf-mention-avatar nf-mention-avatar--initial">
                                {(item.full_name || item.email || '?')[0].toUpperCase()}
                            </div>
                        )}
                        <span className="truncate">{item.full_name || item.email}</span>
                    </button>
                ))
            ) : (
                <div className="nf-mention-empty">Nenhum usuário encontrado</div>
            )}
        </div>
    );
});
